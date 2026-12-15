package com.ecare.backend.dto.medicalrecord;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CreateChronicConditionRequest(
        @NotBlank @Size(max = 200)
        @Pattern(regexp = "(?s).*\\p{L}.*", message = "conditionName must contain at least one letter")
        String conditionName,
        @PastOrPresent @NotNull LocalDate diagnosedDate,
        @Size(max = 30) String severity,
        @Size(max = 2000) String notes
) {
}
