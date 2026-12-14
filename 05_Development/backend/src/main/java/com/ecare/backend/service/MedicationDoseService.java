package com.ecare.backend.service;

import com.ecare.backend.dto.medication.MedicationAdherenceResponse;
import com.ecare.backend.dto.medication.MedicationDoseResponse;
import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.repository.NursingCareOrderRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

/**
 * Medication schedule, intake confirmation (BR-04), and adherence summary
 * (UC-20, UC-21, UC-22).
 */
@Service
@RequiredArgsConstructor
public class MedicationDoseService {

    private static final String STATUS_PENDING = "Pending";
    private static final String STATUS_TAKEN = "Taken";
    private static final String STATUS_MISSED = "Missed";

    private final MedicationDoseRepository medicationDoseRepository;
    private final NursingCareOrderRepository nursingCareOrderRepository;
    private final PatientAccessService patientAccessService;
    private final AuditLogService auditLogService;
    private final PrescriptionRepository prescriptionRepository;

    @Transactional(readOnly = true)
    public List<MedicationDoseResponse> listDoses(CurrentActor actor, Integer patientId,
            LocalDateTime from, LocalDateTime to) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        requireCanViewDoses(actor, patient);

        LocalDate today = LocalDate.now();
        LocalDateTime effectiveFrom = from != null ? from : today.atStartOfDay();
        LocalDateTime effectiveTo = to != null ? to : today.atTime(LocalTime.of(23, 59, 59));
        validateRange(effectiveFrom, effectiveTo);

        List<MedicationDose> doses = medicationDoseRepository
                .findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(
                        patientId, effectiveFrom, effectiveTo);

        auditLogService.record(
                actor.userId(),
                "VIEW_MEDICATION_DOSES",
                "Patient",
                patientId.longValue(),
                "Viewed medication schedule from " + effectiveFrom + " to " + effectiveTo,
                actor.ipAddress());

        return doses.stream().map(dose -> this.toResponse(dose)).toList();
    }

    @Transactional
    public MedicationDoseResponse confirmDose(CurrentActor actor, Long doseId) {
        // Lock the course before loading the dose so a waiting request cannot use a stale Pending entity.
        Integer prescriptionId = medicationDoseRepository.findPrescriptionIdByDoseId(doseId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Medication dose not found"));
        prescriptionRepository.findByIdForUpdate(prescriptionId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Prescription not found"));
        MedicationDose dose = medicationDoseRepository.findById(doseId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Medication dose not found"));

        Patient patient = dose.getPatient();
        requireCanConfirmDose(actor, patient);

        if (!STATUS_PENDING.equalsIgnoreCase(dose.getStatus())) {
            throw new ApiException(ErrorCode.MEDICATION_DOSE_NOT_PENDING, "Only pending medication doses can be confirmed");
        }

        dose.setStatus(STATUS_TAKEN);
        dose.setConfirmedAt(LocalDateTime.now());
        dose.setConfirmedBy(actor.userId());

        MedicationDose saved = medicationDoseRepository.save(dose);

        auditLogService.recordInTransaction(
                actor.userId(),
                "CONFIRM_MEDICATION_DOSE",
                "MedicationDose",
                saved.getDoseId(),
                "Confirmed medication dose for patient " + patient.getPatientId(),
                actor.ipAddress());

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public MedicationAdherenceResponse getAdherence(CurrentActor actor, Integer patientId,
            LocalDateTime from, LocalDateTime to) {
        return getAdherence(actor, patientId, from, to, false);
    }

    @Transactional(readOnly = true)
    public MedicationAdherenceResponse getAdherence(CurrentActor actor, Integer patientId,
            LocalDateTime from, LocalDateTime to, boolean allTime) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireCanViewPrescriptionsAndAdherence(actor, patient);

        if (allTime && from != null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "allTime must not be combined with from");
        }
        // Preserve existing callers' default range; the new all-time option uses clinic dates.
        LocalDate today = allTime ? LocalDate.now(AppointmentService.CLINIC_ZONE) : LocalDate.now();
        LocalDateTime effectiveFrom = from != null ? from : today.minusDays(30).atStartOfDay();
        LocalDateTime effectiveTo = to != null ? to : today.atTime(LocalTime.of(23, 59, 59));
        if (allTime) {
            LocalDateTime earliest = medicationDoseRepository.findEarliestScheduledAt(patientId, effectiveTo);
            effectiveFrom = earliest == null ? effectiveTo.toLocalDate().atStartOfDay()
                    : earliest.toLocalDate().atStartOfDay();
        }
        validateRange(effectiveFrom, effectiveTo);

        List<MedicationDose> doses = medicationDoseRepository
                .findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(
                        patientId, effectiveFrom, effectiveTo);

        long taken = doses.stream().filter(d -> STATUS_TAKEN.equalsIgnoreCase(d.getStatus())).count();
        long missed = doses.stream().filter(d -> STATUS_MISSED.equalsIgnoreCase(d.getStatus())).count();
        long pending = doses.stream().filter(d -> STATUS_PENDING.equalsIgnoreCase(d.getStatus())).count();
        long completed = taken + missed;

        BigDecimal rate = completed == 0
                ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.valueOf(taken)
                        .multiply(BigDecimal.valueOf(100))
                        .divide(BigDecimal.valueOf(completed), 2, RoundingMode.HALF_UP);

        auditLogService.record(
                actor.userId(),
                "VIEW_MEDICATION_ADHERENCE",
                "Patient",
                patientId.longValue(),
                "Viewed medication adherence from " + effectiveFrom + " to " + effectiveTo,
                actor.ipAddress());

        return MedicationAdherenceResponse.builder()
                .patientId(patientId)
                .from(effectiveFrom)
                .to(effectiveTo)
                .totalDoses(doses.size())
                .takenDoses(taken)
                .missedDoses(missed)
                .pendingDoses(pending)
                .adherenceRate(rate)
                .build();
    }

    /**
     * UC-20 View Medication Schedule whitelist:
     * Elderly (self), Accepted Family Member (BR-02), or Nurse assigned an Open care order for this patient.
     */
    private void requireCanViewDoses(CurrentActor actor, Patient patient) {
        if (actor.isElderly() && actor.userId().equals(patient.getUserId())) {
            return;
        }
        if (patientAccessService.isAcceptedFamilyMember(actor, patient)) {
            return;
        }
        if (actor.isNurse()
                && nursingCareOrderRepository.hasOpenAssignedOrder(actor.userId(), patient.getPatientId())) {
            return;
        }
        throw new ApiException(ErrorCode.FORBIDDEN,
                "Only the patient, an accepted family member, or an assigned nurse can view medication schedule");
    }

    /**
     * Enforces BR-04: Elderly self-confirms, or a Nurse currently checked in (not
     * yet checked out)
     * on a care order for the same patient confirms on their behalf.
     */
    private void requireCanConfirmDose(CurrentActor actor, Patient patient) {
        if (actor.isElderly() && actor.userId().equals(patient.getUserId())) {
            return;
        }
        if (actor.isNurse()
                && nursingCareOrderRepository.hasActiveCheckedInOrder(actor.userId(), patient.getPatientId())) {
            return;
        }
        throw new ApiException(ErrorCode.FORBIDDEN,
                "Only the patient or a checked-in nurse for this patient can confirm medication intake");
    }

    private void validateRange(LocalDateTime from, LocalDateTime to) {
        if (to.isBefore(from)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "to must not be before from");
        }
    }

    private MedicationDoseResponse toResponse(MedicationDose dose) {
        PrescriptionItem item = dose.getPrescriptionItem();
        Integer prescriptionId = item != null && item.getPrescription() != null
                ? item.getPrescription().getPrescriptionId()
                : null;

        return MedicationDoseResponse.builder()
                .doseId(dose.getDoseId())
                .prescriptionId(prescriptionId)
                .prescriptionItemId(item == null ? null : item.getItemId())
                .patientId(dose.getPatient().getPatientId())
                .medicineName(item == null ? null : item.getMedicineName())
                .viName(item == null ? null : item.getViName())
                .dosage(item == null ? null : item.getDosage())
                .unit(item == null ? null : item.getUnit())
                .instructions(item == null ? null : item.getInstructions())
                .scheduledAt(dose.getScheduledAt())
                .status(dose.getStatus())
                .confirmedAt(dose.getConfirmedAt())
                .confirmedBy(dose.getConfirmedBy())
                .build();
    }
}
