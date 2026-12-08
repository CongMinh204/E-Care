package com.ecare.backend.dto.medicalrecord;

import java.time.LocalDate;

public record ChronicConditionResponse(
        Integer conditionId,
        Integer medicalRecordId,
        String conditionName,
        LocalDate diagnosedDate,
        String severity,
        String notes,
        String status,
        Integer createdBy
) {
}
