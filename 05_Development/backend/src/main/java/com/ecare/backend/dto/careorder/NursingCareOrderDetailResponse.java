package com.ecare.backend.dto.careorder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record NursingCareOrderDetailResponse(
        Integer id,
        Integer patientId,
        String patientName,
        String patientCode,
        Integer patientAge,
        String patientAddress,
        Integer doctorId,
        String doctorName,
        Integer assignedNurseId,
        String assignedNurseName,
        String orderTitle,
        String orderType,
        String instructions,
        LocalDateTime scheduledStart,
        LocalDateTime scheduledEnd,
        boolean requiresVitals,
        boolean requiresMedAdmin,
        String status,
        LocalDateTime checkInTime,
        LocalDateTime checkOutTime,
        String resultNotes,
        String medicationAdminRecord,
        List<VitalReadingItem> vitals,
        List<OrderMedicationDoseItem> doses) {

    public record VitalReadingItem(
            Long id,
            Integer heartRate,
            BigDecimal spo2,
            Integer systolicBp,
            Integer diastolicBp,
            BigDecimal temperature,
            LocalDateTime measuredAt) {
    }

    public record OrderMedicationDoseItem(
            Long doseId,
            String medicineName,
            String dosage,
            String unit,
            LocalDateTime scheduledAt,
            String status,
            LocalDateTime confirmedAt) {
    }
}
