package com.ecare.backend.service;

import com.ecare.backend.dto.prescription.CreatePrescriptionRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import com.ecare.backend.dto.prescription.PrescriptionResponse;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.Prescription;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.MedicationDoseRepository;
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
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Prescription creation, update, stop and automatic medication dose generation (UC-18, UC-19).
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
        return create(actor.userId(), actor.ipAddress(), patient, doctorId, appointment, request.getDiagnosis(),
                request.getStartDate(), request.getEndDate(), request.getNotes(), request.getItems());
    }

    /**
     * The prescription written during the exam (UC-26 + UC-18), created when the doctor completes the visit, in
     * the same transaction: the patient gets the medicines and their reminders together with the result.
     * The caller has checked that the user is the doctor of this checked-in appointment.
     */
    @Transactional
    public PrescriptionResponse createForVisit(Integer userId, String ip, Appointment appointment, String diagnosis,
                                               List<PrescriptionItemRequest> items) {
        Patient patient = appointment.getPatient();
        validateAppointmentForPrescription(appointment, patient.getPatientId());
        LocalDate start = appointment.getScheduledStart().toLocalDate();
        int longest = items.stream().mapToInt(i -> i.getDurationDays() == null ? 1 : i.getDurationDays()).max()
                .orElse(1);
        return create(userId, ip, patient, appointment.getDoctor().getDoctorId(), appointment, diagnosis, start,
                start.plusDays(longest - 1L), null, items);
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
        // Items of all these prescriptions in one query.
        return prescriptionItemRepository.findByPrescriptionPrescriptionIdIn(appointmentOf.keySet()).stream()
                .collect(Collectors.groupingBy(i -> appointmentOf.get(i.getPrescription().getPrescriptionId()),
                        Collectors.mapping(PrescriptionService::toItemResponse, Collectors.toList())));
    }

    /** Medicines of the patient's active prescriptions ("prescribe the current medicines again"). */
    @Transactional(readOnly = true)
    public List<PrescriptionItemResponse> activeItemsOfPatient(Integer patientId) {
        return prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(patientId).stream()
                .filter(p -> STATUS_ACTIVE.equalsIgnoreCase(p.getStatus()))
                .flatMap(p -> prescriptionItemRepository.findByPrescriptionPrescriptionId(p.getPrescriptionId())
                        .stream())
                .map(PrescriptionService::toItemResponse)
                .toList();
    }

    private static PrescriptionItemResponse toItemResponse(PrescriptionItem item) {
        return PrescriptionItemResponse.builder()
                .itemId(item.getItemId())
                .medicineName(item.getMedicineName())
                .dosage(item.getDosage())
                .unit(item.getUnit())
                .frequencyPerDay(item.getFrequencyPerDay())
                .scheduleTimes(item.getScheduleTimes())
                .durationDays(item.getDurationDays())
                .instructions(item.getInstructions())
                .build();
    }

    private PrescriptionResponse create(Integer userId, String ip, Patient patient, Integer doctorId,
                                        Appointment appointment, String diagnosis, LocalDate startDate,
                                        LocalDate endDate, String notes, List<PrescriptionItemRequest> items) {
        List<ParsedItem> parsedItems = parseAndValidateItems(items);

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
                    toEntity(savedPrescription, parsed.request(), parsed.normalizedScheduleTimes()));
            savedItems.add(savedItem);
            dosesToSave.addAll(generateDoses(patient, savedItem, savedPrescription.getStartDate(),
                    parsed.times(), null));
        }

        if (!dosesToSave.isEmpty()) {
            medicationDoseRepository.saveAll(dosesToSave);
        }

        auditLogService.record(
                userId,
                "CREATE_PRESCRIPTION",
                "Prescription",
                savedPrescription.getPrescriptionId() == null
                        ? null : savedPrescription.getPrescriptionId().longValue(),
                "Created prescription for patient " + patient.getPatientId()
                        + " with " + savedItems.size() + " items and " + dosesToSave.size() + " doses",
                ip
        );

        return toResponse(savedPrescription, savedItems);
    }

    @Transactional
    public PrescriptionResponse updatePrescription(CurrentActor actor, Integer prescriptionId,
                                                   UpdatePrescriptionRequest request) {
        Prescription prescription = findPrescriptionOrThrow(prescriptionId);
        Patient patient = prescription.getPatient();
        patientAccessService.requirePrescriber(actor, patient, prescription.getDoctorId());

        if (!STATUS_ACTIVE.equalsIgnoreCase(prescription.getStatus())) {
            throw new ApiException(ErrorCode.CONFLICT, "Only active prescriptions can be updated");
        }
        validateDateRange(request.getStartDate(), request.getEndDate());

        List<ParsedItem> parsedItems = parseAndValidateItems(request.getItems());
        LocalDateTime now = LocalDateTime.now();

        // Remove only future Pending doses; keep Taken/Missed doses intact (UC-19).
        medicationDoseRepository.deleteFutureDoses(prescriptionId, DOSE_PENDING, now);

        // Delete old items only if no historical doses still reference them (avoids FK violation).
        List<PrescriptionItem> existingItems =
                prescriptionItemRepository.findByPrescriptionPrescriptionId(prescriptionId);
        for (PrescriptionItem oldItem : existingItems) {
            if (!medicationDoseRepository.existsByPrescriptionItemItemId(oldItem.getItemId())) {
                prescriptionItemRepository.delete(oldItem);
            }
        }

        prescription.setDiagnosis(request.getDiagnosis());
        prescription.setStartDate(request.getStartDate());
        prescription.setEndDate(request.getEndDate());
        prescription.setNotes(request.getNotes());
        Prescription savedPrescription = prescriptionRepository.save(prescription);

        List<PrescriptionItem> newItems = new ArrayList<>();
        List<MedicationDose> regeneratedDoses = new ArrayList<>();

        for (ParsedItem parsed : parsedItems) {
            PrescriptionItem savedItem = prescriptionItemRepository.save(
                    toEntity(savedPrescription, parsed.request(), parsed.normalizedScheduleTimes()));
            newItems.add(savedItem);
            regeneratedDoses.addAll(generateDoses(patient, savedItem, savedPrescription.getStartDate(),
                    parsed.times(), now));
        }

        if (!regeneratedDoses.isEmpty()) {
            medicationDoseRepository.saveAll(regeneratedDoses);
        }

        auditLogService.record(
                actor.userId(),
                "UPDATE_PRESCRIPTION",
                "Prescription",
                savedPrescription.getPrescriptionId().longValue(),
                "Updated prescription with " + newItems.size()
                        + " new items and " + regeneratedDoses.size() + " future doses",
                actor.ipAddress()
        );

        return toResponse(savedPrescription, newItems);
    }

    /**
     *  Dừng thuốc 
     * @param actor
     * @param prescriptionId
     * @return
     */
    @Transactional
    public PrescriptionResponse stopPrescription(CurrentActor actor, Integer prescriptionId) {
        Prescription prescription = findPrescriptionOrThrow(prescriptionId);
        patientAccessService.requirePrescriber(actor, prescription.getPatient(), prescription.getDoctorId());

        if (!STATUS_ACTIVE.equalsIgnoreCase(prescription.getStatus())) {
            throw new ApiException(ErrorCode.CONFLICT, "Only active prescriptions can be stopped");
        }

        medicationDoseRepository.deleteFutureDoses(prescriptionId, DOSE_PENDING, LocalDateTime.now());

        prescription.setStatus(STATUS_CANCELLED);
        Prescription saved = prescriptionRepository.save(prescription);

        auditLogService.record(
                actor.userId(),
                "STOP_PRESCRIPTION",
                "Prescription",
                saved.getPrescriptionId().longValue(),
                "Stopped prescription and cancelled future pending doses",
                actor.ipAddress()
        );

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
                actor.ipAddress()
        );

        return prescriptions.stream()
                .map(p -> toResponse(p, prescriptionItemRepository.findByPrescriptionPrescriptionId(p.getPrescriptionId())))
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
                actor.ipAddress()
        );

        return toResponse(prescription, items);
    }

    private Prescription findPrescriptionOrThrow(Integer prescriptionId) {
        return prescriptionRepository.findById(prescriptionId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Prescription not found"));
    }

    private void validateAppointmentForPrescription(Appointment appointment, Integer patientId) {
        if (appointment.getPatient() == null || !patientId.equals(appointment.getPatient().getPatientId())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Appointment does not belong to this patient");
        }
        if ("Cancelled".equalsIgnoreCase(appointment.getStatus())) {
            throw new ApiException(ErrorCode.CONFLICT, "Cannot create prescription for a cancelled appointment");
        }
        boolean checkedIn = appointment.getCheckInTime() != null;
        boolean completed = "Completed".equalsIgnoreCase(appointment.getStatus());
        if (!checkedIn && !completed) {
            throw new ApiException(ErrorCode.CONFLICT,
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
        List<ParsedItem> parsed = new ArrayList<>();
        for (PrescriptionItemRequest item : items) {
            if (item.getDurationDays() != null && item.getDurationDays() > MAX_DURATION_DAYS) {
                throw new ApiException(ErrorCode.PRESCRIPTION_TOO_LONG);
            }
            List<LocalTime> times = MedicationScheduleUtils.parseScheduleTimes(
                    item.getScheduleTimes(), item.getFrequencyPerDay());
            String normalized = times.stream()
                    .map(t -> t.format(DateTimeFormatter.ofPattern("HH:mm")))
                    .reduce((a, b) -> a + "," + b)
                    .orElse("");
            parsed.add(new ParsedItem(item, times, normalized));
        }
        return parsed;
    }

    private PrescriptionItem toEntity(Prescription prescription, PrescriptionItemRequest req,
                                      String normalizedScheduleTimes) {
        return PrescriptionItem.builder()
                .prescription(prescription)
                .medicineName(req.getMedicineName().trim())
                .dosage(req.getDosage().trim())
                .unit(req.getUnit().trim())
                .frequencyPerDay(req.getFrequencyPerDay())
                .scheduleTimes(normalizedScheduleTimes)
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
                .map(i -> PrescriptionItemResponse.builder()
                        .itemId(i.getItemId())
                        .medicineName(i.getMedicineName())
                        .dosage(i.getDosage())
                        .unit(i.getUnit())
                        .frequencyPerDay(i.getFrequencyPerDay())
                        .scheduleTimes(i.getScheduleTimes())
                        .durationDays(i.getDurationDays())
                        .instructions(i.getInstructions())
                        .build())
                .toList();

        return PrescriptionResponse.builder()
                .prescriptionId(prescription.getPrescriptionId())
                .patientId(prescription.getPatient().getPatientId())
                .doctorId(prescription.getDoctorId())
                .doctorName(doctorName)
                .appointmentId(prescription.getAppointmentId())
                .diagnosis(prescription.getDiagnosis())
                .startDate(prescription.getStartDate())
                .endDate(prescription.getEndDate())
                .notes(prescription.getNotes())
                .status(prescription.getStatus())
                .items(itemResponses)
                .build();
    }

    private record ParsedItem(PrescriptionItemRequest request, List<LocalTime> times,
                              String normalizedScheduleTimes) {
    }
}
