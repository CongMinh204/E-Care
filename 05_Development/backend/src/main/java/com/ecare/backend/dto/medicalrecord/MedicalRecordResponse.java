package com.ecare.backend.dto.medicalrecord;

import java.math.BigDecimal;
import java.util.List;

public record MedicalRecordResponse(
        Integer medicalRecordId,
        Integer patientId,
        String bloodType,
        String allergies,
        String pastDiagnoses,
        BigDecimal heightCm,
        BigDecimal weightKg,
        Integer updatedBy,
        List<ChronicConditionResponse> chronicConditions,
        List<AppointmentSummaryDto> appointments
) {
}
