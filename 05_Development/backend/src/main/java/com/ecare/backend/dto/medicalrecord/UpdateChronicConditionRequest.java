package com.ecare.backend.dto.medicalrecord;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record UpdateChronicConditionRequest(
        @NotBlank @Size(max = 200) String conditionName,
        LocalDate diagnosedDate,
        @Size(max = 30) String severity,
        String notes,
        @NotBlank @Size(max = 30) String status
) {
}
