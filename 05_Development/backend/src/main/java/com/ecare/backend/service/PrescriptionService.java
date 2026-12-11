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
import java.util.List;

/**
 * Prescription creation, update, stop and automatic medication dose generation (UC-18, UC-19).
 */
@Service
@RequiredArgsConstructor
public class PrescriptionService {

    private static final String STATUS_ACTIVE = "Active";
    private static final String STATUS_CANCELLED = "Cancelled";
    private static final String DOSE_PENDING = "Pending";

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
        Integer doctorId = patientAccessService.requireResponsibleDoctor(actor, patient);

        Appointment appointment = appointmentRepository.findById(request.getAppointmentId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Appointment not found"));
        validateAppointmentForPrescription(appointment, patient.getPatientId());
        validateDateRange(request.getStartDate(), request.getEndDate());

        List<ParsedItem> parsedItems = parseAndValidateItems(request.getItems());
        validateNoDuplicateActiveMedicines(patient.getPatientId(), null, parsedItems);

        Prescription prescription = Prescription.builder()
                .patient(patient)
                .doctorId(doctorId)
                .appointmentId(appointment.getAppointmentId())
                .diagnosis(request.getDiagnosis())
                .startDate(request.getStartDate())
                .endDate(request.getEndDate())
                .notes(request.getNotes())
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
                actor.userId(),
                "CREATE_PRESCRIPTION",
                "Prescription",
                savedPrescription.getPrescriptionId() == null
                        ? null : savedPrescription.getPrescriptionId().longValue(),
                "Created prescription for patient " + patient.getPatientId()
                        + " with " + savedItems.size() + " items and " + dosesToSave.size() + " doses",
                actor.ipAddress()
        );

        return toResponse(savedPrescription, savedItems);
    }

    @Transactional
    public PrescriptionResponse updatePrescription(CurrentActor actor, Integer prescriptionId,
                                                   UpdatePrescriptionRequest request) {
        Prescription prescription = findPrescriptionOrThrow(prescriptionId);
        Patient patient = prescription.getPatient();
        patientAccessService.requireResponsibleDoctor(actor, patient);

        if (!STATUS_ACTIVE.equalsIgnoreCase(prescription.getStatus())) {
            throw new ApiException(ErrorCode.PRESCRIPTION_NOT_ACTIVE, "Only active prescriptions can be updated");
        }
        validateDateRange(request.getStartDate(), request.getEndDate());

        List<ParsedItem> parsedItems = parseAndValidateItems(request.getItems());
        validateNoDuplicateActiveMedicines(patient.getPatientId(), prescriptionId, parsedItems);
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
        patientAccessService.requireResponsibleDoctor(actor, prescription.getPatient());

        if (!STATUS_ACTIVE.equalsIgnoreCase(prescription.getStatus())) {
            throw new ApiException(ErrorCode.PRESCRIPTION_NOT_ACTIVE, "Only active prescriptions can be stopped");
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
            throw new ApiException(ErrorCode.APPOINTMENT_CANCELLED, "Cannot create prescription for a cancelled appointment");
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
        java.util.Set<String> seenNames = new java.util.HashSet<>();
        List<ParsedItem> parsed = new ArrayList<>();
        for (PrescriptionItemRequest item : items) {
            String normalizedName = item.getMedicineName().trim().toLowerCase(java.util.Locale.ROOT);
            if (!seenNames.add(normalizedName)) {
                throw new ApiException(ErrorCode.DUPLICATE_MEDICINE,
                        "Duplicate medicine in prescription: " + item.getMedicineName().trim());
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

    private void validateNoDuplicateActiveMedicines(Integer patientId, Integer excludePrescriptionId,
                                                    List<ParsedItem> parsedItems) {
        List<Prescription> existing = prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(patientId);
        if (existing == null || existing.isEmpty()) {
            return;
        }
        java.util.Set<String> activeNames = new java.util.HashSet<>();
        for (Prescription rx : existing) {
            if (!STATUS_ACTIVE.equalsIgnoreCase(rx.getStatus())) {
                continue;
            }
            if (excludePrescriptionId != null && excludePrescriptionId.equals(rx.getPrescriptionId())) {
                continue;
            }
            List<PrescriptionItem> rxItems =
                    prescriptionItemRepository.findByPrescriptionPrescriptionId(rx.getPrescriptionId());
            for (PrescriptionItem item : rxItems) {
                if (item.getMedicineName() != null) {
                    activeNames.add(item.getMedicineName().trim().toLowerCase(java.util.Locale.ROOT));
                }
            }
        }
        for (ParsedItem parsed : parsedItems) {
            String name = parsed.request().getMedicineName().trim();
            if (activeNames.contains(name.toLowerCase(java.util.Locale.ROOT))) {
                throw new ApiException(ErrorCode.MEDICINE_ALREADY_PRESCRIBED,
                        "Medicine is already in an active prescription: " + name);
            }
        }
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
