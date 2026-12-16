package com.ecare.backend.dto.medicalrecord;

import com.fasterxml.jackson.annotation.JsonInclude;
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
        List<AppointmentSummaryDto> appointments,
        @JsonInclude(JsonInclude.Include.NON_NULL) LatestCompletedVisitResponse latestCompletedVisit,
        @JsonInclude(JsonInclude.Include.NON_NULL) PrimaryFamilyContactResponse primaryFamilyContact
) {
}
