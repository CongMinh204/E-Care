package com.ecare.backend.service;

import com.ecare.backend.dto.prescription.CreatePrescriptionRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import com.ecare.backend.dto.prescription.PrescriptionResponse;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Medicine;
import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.Prescription;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.repository.MedicineRepository;
import com.ecare.backend.repository.PrescriptionItemRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import com.ecare.backend.utils.MedicationScheduleUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Prescription creation, update, stop and automatic medication dose generation
 * (UC-18, UC-19).
 */
@Service
@RequiredArgsConstructor
public class PrescriptionService {

    private static final String STATUS_ACTIVE = "Active";
    private static final String STATUS_CANCELLED = "Cancelled";
    private static final String DOSE_PENDING = "Pending";
    /** Thông tư 26/2025/TT-BYT: at most 30 days per medicine, up to 90 days for listed chronic diseases. */
    static final int MAX_DURATION_DAYS = 90;

    private final PrescriptionRepository prescriptionRepository;
    private final PrescriptionItemRepository prescriptionItemRepository;
    private final MedicationDoseRepository medicationDoseRepository;
    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final MedicineRepository medicineRepository;
    private final PatientAccessService patientAccessService;
    private final AuditLogService auditLogService;

    @Transactional
    public PrescriptionResponse createPrescription(CurrentActor actor, CreatePrescriptionRequest request) {
        Patient patient = patientAccessService.findPatientOrThrow(request.getPatientId());
        Appointment appointment = appointmentRepository.findById(request.getAppointmentId()).orElse(null);
        Integer examiningDoctorId = appointment != null && appointment.getDoctor() != null
                ? appointment.getDoctor().getDoctorId() : null;
        // The responsible doctor or the doctor of the appointment (direction A, agreed in the team).
        Integer doctorId = patientAccessService.requirePrescriber(actor, patient, examiningDoctorId);
        if (appointment == null) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Appointment not found");
        }
        validateAppointmentForPrescription(appointment, patient.getPatientId());
        validateDateRange(request.getStartDate(), request.getEndDate());

        List<ParsedItem> parsedItems = parseAndValidateItems(request.getItems());
        validateItemDateRanges(request.getStartDate(), request.getEndDate(), parsedItems);
        validateNoDuplicateActiveMedicines(patient.getPatientId(), null, request.getStartDate(), parsedItems);
        return create(actor.userId(), actor.ipAddress(), patient, doctorId, appointment, request.getDiagnosis(),
                request.getStartDate(), request.getEndDate(), request.getNotes(), parsedItems);
    }

    /**
     * The prescription written during the exam (UC-26 + UC-18), created when the doctor completes the visit, in
     * the same transaction: the patient gets the medicines and their schedule together with the result.
     * When the doctor of the visit is the responsible doctor, an active prescription that has one of these
     * medicines is stopped first: the new prescription replaces it ("prescribe the current medicines again").
     * Another doctor cannot stop the responsible doctor's prescription, so a medicine already prescribed is
     * refused (MEDICINE_ALREADY_PRESCRIBED). The caller has checked that the user is the doctor of this
     * checked-in appointment.
     */
    @Transactional
    public PrescriptionResponse createForVisit(Integer userId, String ip, Appointment appointment, String diagnosis,
                                               List<PrescriptionItemRequest> items) {
        Patient patient = appointment.getPatient();
        validateAppointmentForPrescription(appointment, patient.getPatientId());
        LocalDate start = appointment.getScheduledStart().toLocalDate();
        List<ParsedItem> parsedItems = parseAndValidateItems(items);
        int longest = parsedItems.stream().mapToInt(i -> i.request().getDurationDays()).max().orElse(1);
        Integer doctorId = appointment.getDoctor().getDoctorId();
        if (doctorId.equals(patient.getResponsibleDoctorId())) {
            stopReplacedPrescriptions(userId, ip, patient.getPatientId(), parsedItems);
        }
        validateNoDuplicateActiveMedicines(patient.getPatientId(), null, start, parsedItems);
        return create(userId, ip, patient, doctorId, appointment, diagnosis, start,
                start.plusDays(longest - 1L), null, parsedItems);
    }

    /** Stops the patient's active prescriptions that contain one of the new medicines. */
    private void stopReplacedPrescriptions(Integer userId, String ip, Integer patientId, List<ParsedItem> parsed) {
        Set<Integer> newIds = parsed.stream().map(p -> p.medicine().getMedicineId()).collect(Collectors.toSet());
        // Load IDs only: read each prescription's current state after acquiring its dose/update lock.
        List<Integer> prescriptionIds = prescriptionRepository.findIdsForPatient(patientId);
        for (Integer prescriptionId : prescriptionIds) {
            Prescription rx = prescriptionRepository.findByIdForUpdate(prescriptionId)
                    .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Prescription not found"));
            if (!STATUS_ACTIVE.equalsIgnoreCase(rx.getStatus())) {
                continue;
            }
            boolean shares = prescriptionItemRepository.findByPrescriptionPrescriptionId(rx.getPrescriptionId())
                    .stream()
                    .anyMatch(i -> i.isCurrent() && i.getMedicineId() != null && newIds.contains(i.getMedicineId()));
            if (!shares) {
                continue;
            }
            medicationDoseRepository.deleteFutureDoses(rx.getPrescriptionId(), DOSE_PENDING, LocalDateTime.now());
            rx.setStatus(STATUS_CANCELLED);
            prescriptionRepository.save(rx);
            auditLogService.recordInTransaction(userId, "STOP_PRESCRIPTION", "Prescription", rx.getPrescriptionId().longValue(),
                    "Replaced by the prescription of a new visit", ip);
        }
    }

    /** Medicines prescribed in each of these appointments (the visit result shows them). */
    @Transactional(readOnly = true)
    public Map<Integer, List<PrescriptionItemResponse>> itemsOfAppointments(Collection<Integer> appointmentIds) {
        if (appointmentIds.isEmpty()) {
            return Map.of();
        }
        List<Prescription> prescriptions = prescriptionRepository.findByAppointmentIdIn(appointmentIds);
        if (prescriptions.isEmpty()) {
            return Map.of();
        }
        Map<Integer, Integer> appointmentOf = prescriptions.stream()
                .collect(Collectors.toMap(Prescription::getPrescriptionId, Prescription::getAppointmentId));
        // Items of all these prescriptions in one query; only the current version of each item.
        return prescriptionItemRepository.findByPrescriptionPrescriptionIdIn(appointmentOf.keySet()).stream()
                .filter(PrescriptionItem::isCurrent)
                .collect(Collectors.groupingBy(i -> appointmentOf.get(i.getPrescription().getPrescriptionId()),
                        Collectors.mapping(PrescriptionService::toItemResponse, Collectors.toList())));
    }

    /** Current medicines of the patient's active prescriptions ("prescribe the current medicines again"). */
    @Transactional(readOnly = true)
    public List<PrescriptionItemResponse> activeItemsOfPatient(Integer patientId) {
        return prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(patientId).stream()
                .filter(p -> STATUS_ACTIVE.equalsIgnoreCase(p.getStatus()))
                .flatMap(p -> prescriptionItemRepository.findByPrescriptionPrescriptionId(p.getPrescriptionId())
                        .stream())
                .filter(PrescriptionItem::isCurrent)
                .map(PrescriptionService::toItemResponse)
                .toList();
    }

    private static PrescriptionItemResponse toItemResponse(PrescriptionItem i) {
        return PrescriptionItemResponse.builder()
                .itemId(i.getItemId())
                .medicineId(i.getMedicineId())
                .current(i.isCurrent())
                .medicineName(i.getMedicineName())
                .viName(i.getViName())
                .dosage(i.getDosage())
                .unit(i.getUnit())
                .frequencyPerDay(i.getFrequencyPerDay())
                .scheduleTimes(i.getScheduleTimes())
                .durationDays(i.getDurationDays())
                .instructions(i.getInstructions())
                .build();
    }

    private PrescriptionResponse create(Integer userId, String ip, Patient patient, Integer doctorId,
                                        Appointment appointment, String diagnosis, LocalDate startDate,
                                        LocalDate endDate, String notes, List<ParsedItem> parsedItems) {
        Prescription prescription = Prescription.builder()
                .patient(patient)
                .doctorId(doctorId)
                .appointmentId(appointment.getAppointmentId())
                .diagnosis(diagnosis)
                .startDate(startDate)
                .endDate(endDate)
                .notes(notes)
                .status(STATUS_ACTIVE)
                .build();

        Prescription savedPrescription = prescriptionRepository.save(prescription);

        List<PrescriptionItem> savedItems = new ArrayList<>();
        List<MedicationDose> dosesToSave = new ArrayList<>();

        for (ParsedItem parsed : parsedItems) {
            PrescriptionItem savedItem = prescriptionItemRepository.save(
                    toEntity(savedPrescription, parsed));
            savedItems.add(savedItem);
            dosesToSave.addAll(generateDoses(patient, savedItem, savedPrescription.getStartDate(),
                    parsed.times(), null));
        }

        if (!dosesToSave.isEmpty()) {
            medicationDoseRepository.saveAll(dosesToSave);
        }

        auditLogService.recordInTransaction(
                userId,
                "CREATE_PRESCRIPTION",
                "Prescription",
                savedPrescription.getPrescriptionId() == null
                        ? null
                        : savedPrescription.getPrescriptionId().longValue(),
                "Created prescription for patient " + patient.getPatientId()
                        + " with " + savedItems.size() + " items and " + dosesToSave.size() + " doses",
                ip);

        return toResponse(savedPrescription, savedItems);
    }

    @Transactional
    public PrescriptionResponse updatePrescription(CurrentActor actor, Integer prescriptionId,
            UpdatePrescriptionRequest request) {
        Prescription prescription = prescriptionRepository.findByIdForUpdate(prescriptionId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Prescription not found"));
        Patient patient = prescription.getPatient();
        // Following the treatment (update, stop) is the responsible doctor's job (BR-01); other doctors only prescribe.
        patientAccessService.requireResponsibleDoctor(actor, patient);

        if (!STATUS_ACTIVE.equalsIgnoreCase(prescription.getStatus())) {
            throw new ApiException(ErrorCode.PRESCRIPTION_NOT_ACTIVE, "Only active prescriptions can be updated");
        }
        if (request.getDiagnosis() != null && !Objects.equals(request.getDiagnosis(), prescription.getDiagnosis())) {
            throw new ApiException(ErrorCode.PRESCRIPTION_DIAGNOSIS_LOCKED);
        }
        if (!Objects.equals(request.getStartDate(), prescription.getStartDate()) && !isStartDateEditable(prescription)) {
            throw new ApiException(ErrorCode.PRESCRIPTION_START_DATE_LOCKED);
        }
        List<ParsedItem> parsedItems = parseAndValidateItems(request.getItems());
        int longestDuration = parsedItems.stream().mapToInt(item -> item.request().getDurationDays()).max().orElseThrow();
        LocalDate endDate = request.getStartDate().plusDays(longestDuration - 1L);
        List<PrescriptionItem> existingItems = prescriptionItemRepository.findByPrescriptionPrescriptionId(prescriptionId);
        List<PrescriptionItem> sources = validateExistingItems(request.getItems(), existingItems);
        validateNoDuplicateActiveMedicines(patient.getPatientId(), prescriptionId, request.getStartDate(), parsedItems);
        LocalDateTime now = LocalDateTime.now();

        // Remove only future Pending doses; keep Taken/Missed doses intact (UC-19).
        medicationDoseRepository.deleteFutureDoses(prescriptionId, DOSE_PENDING, now);

        // Retain snapshots referenced by historical doses, but exclude them from the
        // current regimen.
        for (PrescriptionItem oldItem : existingItems) {
            oldItem.setCurrent(false);
        }
        if (!existingItems.isEmpty()) {
            prescriptionItemRepository.saveAll(existingItems);
            // Retire versions before IDENTITY inserts reach the filtered unique index.
            prescriptionItemRepository.flush();
        }

        prescription.setStartDate(request.getStartDate());
        prescription.setEndDate(endDate);
        prescription.setNotes(request.getNotes());
        Prescription savedPrescription = prescriptionRepository.save(prescription);

        List<PrescriptionItem> newItems = new ArrayList<>();
        List<MedicationDose> regeneratedDoses = new ArrayList<>();

        for (int index = 0; index < parsedItems.size(); index++) {
            ParsedItem parsed = parsedItems.get(index);
            PrescriptionItem nextItem = toEntity(savedPrescription, parsed);
            PrescriptionItem source = sources.get(index);
            if (source != null && source.getMedicineId() != null) {
                nextItem.setMedicineName(source.getMedicineName());
            }
            PrescriptionItem savedItem = prescriptionItemRepository.save(nextItem);
            newItems.add(savedItem);
            regeneratedDoses.addAll(generateDoses(patient, savedItem, savedPrescription.getStartDate(),
                    parsed.times(), now));
        }

        if (!regeneratedDoses.isEmpty()) {
            medicationDoseRepository.saveAll(regeneratedDoses);
        }

        auditLogService.recordInTransaction(
                actor.userId(),
                "UPDATE_PRESCRIPTION",
                "Prescription",
                savedPrescription.getPrescriptionId().longValue(),
                "Updated prescription with " + newItems.size()
                        + " new items and " + regeneratedDoses.size() + " future doses",
                actor.ipAddress());

        List<PrescriptionItem> allVersions = new ArrayList<>(existingItems);
        allVersions.addAll(newItems);
        return toResponse(savedPrescription, allVersions);
    }

    /**
     * Dừng thuốc
     * 
     * @param actor
     * @param prescriptionId
     * @return
     */
    @Transactional
    public PrescriptionResponse stopPrescription(CurrentActor actor, Integer prescriptionId) {
        Prescription prescription = prescriptionRepository.findByIdForUpdate(prescriptionId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Prescription not found"));
        patientAccessService.requireResponsibleDoctor(actor, prescription.getPatient());

        if (!STATUS_ACTIVE.equalsIgnoreCase(prescription.getStatus())) {
            throw new ApiException(ErrorCode.PRESCRIPTION_NOT_ACTIVE, "Only active prescriptions can be stopped");
        }

        medicationDoseRepository.deleteFutureDoses(prescriptionId, DOSE_PENDING, LocalDateTime.now());

        prescription.setStatus(STATUS_CANCELLED);
        Prescription saved = prescriptionRepository.save(prescription);

        auditLogService.recordInTransaction(
                actor.userId(),
                "STOP_PRESCRIPTION",
                "Prescription",
                saved.getPrescriptionId().longValue(),
                "Stopped prescription and cancelled future pending doses",
                actor.ipAddress());

        List<PrescriptionItem> items = prescriptionItemRepository.findByPrescriptionPrescriptionId(prescriptionId);
        return toResponse(saved, items);
    }

    @Transactional(readOnly = true)
    public List<PrescriptionResponse> listPrescriptions(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireCanViewPrescriptionsAndAdherence(actor, patient);

        List<Prescription> prescriptions = prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(patientId);

        auditLogService.record(
                actor.userId(),
                "VIEW_PRESCRIPTIONS",
                "Patient",
                patientId.longValue(),
                "Viewed prescription list",
                actor.ipAddress());

        return prescriptions.stream()
                .map(p -> toResponse(p,
                        prescriptionItemRepository.findByPrescriptionPrescriptionId(p.getPrescriptionId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public PrescriptionResponse getPrescription(CurrentActor actor, Integer prescriptionId) {
        Prescription prescription = findPrescriptionOrThrow(prescriptionId);
        patientAccessService.requireCanViewPrescriptionsAndAdherence(actor, prescription.getPatient());

        List<PrescriptionItem> items = prescriptionItemRepository.findByPrescriptionPrescriptionId(prescriptionId);

        auditLogService.record(
                actor.userId(),
                "VIEW_PRESCRIPTION",
                "Prescription",
                prescription.getPrescriptionId().longValue(),
                "Viewed prescription details",
                actor.ipAddress());

        return toResponse(prescription, items);
    }

    private Prescription findPrescriptionOrThrow(Integer prescriptionId) {
        return prescriptionRepository.findById(prescriptionId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Prescription not found"));
    }

    private boolean isStartDateEditable(Prescription prescription) {
        return STATUS_ACTIVE.equalsIgnoreCase(prescription.getStatus())
                && prescription.getStartDate().isAfter(LocalDate.now(AppointmentService.CLINIC_ZONE))
                && !medicationDoseRepository.existsByPrescriptionItemPrescriptionPrescriptionIdAndStatusIn(
                        prescription.getPrescriptionId(), List.of("Taken", "Missed"));
    }

    private List<PrescriptionItem> validateExistingItems(List<PrescriptionItemRequest> requests,
            List<PrescriptionItem> existing) {
        List<PrescriptionItem> sources = new ArrayList<>();
        Set<Integer> usedIds = new HashSet<>();
        for (PrescriptionItemRequest request : requests) {
            PrescriptionItem source = existing.stream().filter(item -> item.isCurrent()
                    && (request.getItemId() != null
                            ? request.getItemId().equals(item.getItemId())
                            : request.getMedicineId().equals(item.getMedicineId())))
                    .findFirst().orElse(null);
            if (request.getItemId() != null && source == null) {
                throw new ApiException(ErrorCode.PRESCRIPTION_ITEM_LOCKED);
            }
            if (source != null) {
                if (!usedIds.add(source.getItemId())
                        || !Objects.equals(source.getUnit(), request.getUnit().trim())
                        || (source.getMedicineId() != null
                            && (!source.getMedicineId().equals(request.getMedicineId())
                                || (request.getMedicineName() != null
                                    && !Objects.equals(source.getMedicineName(), request.getMedicineName()))))) {
                    throw new ApiException(ErrorCode.PRESCRIPTION_ITEM_LOCKED);
                }
            }
            sources.add(source);
        }
        return sources;
    }

    private void validateAppointmentForPrescription(Appointment appointment, Integer patientId) {
        if (appointment.getPatient() == null || !patientId.equals(appointment.getPatient().getPatientId())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Appointment does not belong to this patient");
        }
        if ("Cancelled".equalsIgnoreCase(appointment.getStatus())) {
            throw new ApiException(ErrorCode.APPOINTMENT_CANCELLED,
                    "Cannot create prescription for a cancelled appointment");
        }
        boolean checkedIn = appointment.getCheckInTime() != null;
        boolean completed = "Completed".equalsIgnoreCase(appointment.getStatus());
        if (!checkedIn && !completed) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_READY_FOR_PRESCRIPTION,
                    "Appointment must be checked in or completed before creating a prescription");
        }
    }

    private void validateDateRange(LocalDate startDate, LocalDate endDate) {
        if (endDate != null && endDate.isBefore(startDate)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "endDate must not be before startDate");
        }
    }

    private List<ParsedItem> parseAndValidateItems(List<PrescriptionItemRequest> items) {
        if (items == null || items.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Prescription must contain at least one medicine");
        }
        Set<Integer> seenIds = new HashSet<>();
        List<ParsedItem> parsed = new ArrayList<>();
        for (PrescriptionItemRequest item : items) {
            if (item.getMedicineId() == null || item.getMedicineId() <= 0) {
                throw new ApiException(ErrorCode.MEDICINE_NOT_AVAILABLE);
            }
            if (!seenIds.add(item.getMedicineId())) {
                throw new ApiException(ErrorCode.DUPLICATE_MEDICINE,
                        "Duplicate medicine ID in prescription: " + item.getMedicineId());
            }
            Medicine medicine = medicineRepository.findById(item.getMedicineId())
                    .filter(m -> Boolean.TRUE.equals(m.getIsActive()))
                    .orElseThrow(() -> new ApiException(ErrorCode.MEDICINE_NOT_AVAILABLE));
            if (item.getDurationDays() == null || item.getDurationDays() < 1) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR, "durationDays must be at least 1");
            }
            if (item.getDurationDays() > MAX_DURATION_DAYS) {
                throw new ApiException(ErrorCode.PRESCRIPTION_TOO_LONG);
            }
            List<LocalTime> times = MedicationScheduleUtils.parseScheduleTimes(
                    item.getScheduleTimes(), item.getFrequencyPerDay());
            String normalized = times.stream()
                    .map(t -> t.format(DateTimeFormatter.ofPattern("HH:mm")))
                    .reduce((a, b) -> a + "," + b)
                    .orElse("");
            parsed.add(new ParsedItem(item, medicine, times, normalized));
        }
        return parsed;
    }

    private void validateItemDateRanges(LocalDate startDate, LocalDate endDate, List<ParsedItem> parsedItems) {
        for (ParsedItem parsed : parsedItems) {
            LocalDate finalDay = startDate.plusDays(parsed.request().getDurationDays() - 1L);
            if (endDate != null && endDate.isBefore(finalDay)) {
                throw new ApiException(ErrorCode.PRESCRIPTION_END_DATE_TOO_EARLY);
            }
        }
    }

    private void validateNoDuplicateActiveMedicines(Integer patientId, Integer excludePrescriptionId,
            LocalDate startDate, List<ParsedItem> parsedItems) {
        List<Prescription> existing = prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(patientId);
        if (existing == null || existing.isEmpty()) {
            return;
        }
        for (Prescription rx : existing) {
            if (!STATUS_ACTIVE.equalsIgnoreCase(rx.getStatus())) {
                continue;
            }
            if (excludePrescriptionId != null && excludePrescriptionId.equals(rx.getPrescriptionId())) {
                continue;
            }
            List<PrescriptionItem> rxItems = prescriptionItemRepository
                    .findByPrescriptionPrescriptionId(rx.getPrescriptionId());
            for (PrescriptionItem item : rxItems) {
                if (!item.isCurrent()) {
                    continue;
                }
                LocalDate existingEnd = rx.getStartDate().plusDays(item.getDurationDays() - 1L);
                for (ParsedItem parsed : parsedItems) {
                    LocalDate requestedEnd = startDate.plusDays(parsed.request().getDurationDays() - 1L);
                    if (startDate.isAfter(existingEnd) || rx.getStartDate().isAfter(requestedEnd)) {
                        continue;
                    }
                    if (item.getMedicineId() == null) {
                        throw new ApiException(ErrorCode.PRESCRIPTION_MEDICINE_UNRESOLVED);
                    }
                    if (item.getMedicineId().equals(parsed.medicine().getMedicineId())) {
                        throw new ApiException(ErrorCode.MEDICINE_ALREADY_PRESCRIBED,
                                "Medicine ID overlaps another active prescription: " + item.getMedicineId());
                    }
                }
            }
        }
    }

    private PrescriptionItem toEntity(Prescription prescription, ParsedItem parsed) {
        PrescriptionItemRequest req = parsed.request();
        Medicine medicine = parsed.medicine();
        String name = medicine.getInnName()
                + (medicine.getBrandName() == null || medicine.getBrandName().isBlank()
                        ? ""
                        : " (" + medicine.getBrandName() + ")")
                + " " + medicine.getStrength();
        return PrescriptionItem.builder()
                .prescription(prescription)
                .medicineId(medicine.getMedicineId())
                .medicine(medicine)
                .medicineName(name)
                .current(true)
                .dosage(req.getDosage().trim())
                .unit(req.getUnit().trim())
                .frequencyPerDay(req.getFrequencyPerDay())
                .scheduleTimes(parsed.normalizedScheduleTimes())
                .durationDays(req.getDurationDays())
                .instructions(req.getInstructions())
                .build();
    }

    /** */
    private List<MedicationDose> generateDoses(Patient patient, PrescriptionItem item,
            LocalDate startDate, List<LocalTime> times,
            LocalDateTime onlyAfter) {
        List<MedicationDose> doses = new ArrayList<>();
        for (int day = 0; day < item.getDurationDays(); day++) {
            LocalDate date = startDate.plusDays(day);

            for (LocalTime time : times) {
                LocalDateTime scheduledAt = LocalDateTime.of(date, time);
                if (onlyAfter != null && !scheduledAt.isAfter(onlyAfter)) {
                    continue;
                }
                doses.add(MedicationDose.builder()
                        .prescriptionItem(item)
                        .patient(patient)
                        .scheduledAt(scheduledAt)
                        .status(DOSE_PENDING)
                        .build());
            }
        }
        return doses;
    }

    private PrescriptionResponse toResponse(Prescription prescription, List<PrescriptionItem> items) {
        String doctorName = doctorRepository.findDoctorFullName(prescription.getDoctorId()).orElse(null);
        List<PrescriptionItemResponse> itemResponses = items.stream()
                .map(PrescriptionService::toItemResponse)
                .toList();

        return PrescriptionResponse.builder()
                .prescriptionId(prescription.getPrescriptionId())
                .patientId(prescription.getPatient().getPatientId())
                .doctorId(prescription.getDoctorId())
                .doctorName(doctorName)
                .appointmentId(prescription.getAppointmentId())
                .diagnosis(prescription.getDiagnosis())
                .startDate(prescription.getStartDate())
                .startDateEditable(isStartDateEditable(prescription))
                .endDate(prescription.getEndDate())
                .notes(prescription.getNotes())
                .status(prescription.getStatus())
                .items(itemResponses)
                .build();
    }

    private record ParsedItem(PrescriptionItemRequest request, Medicine medicine, List<LocalTime> times,
            String normalizedScheduleTimes) {
    }
}
