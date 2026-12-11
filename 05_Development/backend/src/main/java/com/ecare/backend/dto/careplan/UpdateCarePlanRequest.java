package com.ecare.backend.dto.careplan;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record UpdateCarePlanRequest(
        @NotBlank @Size(max = 2000)
        @Pattern(regexp = "(?s).*\\p{L}.*", message = "treatmentGoals must contain at least one letter")
        String treatmentGoals,
        @Size(max = 2000) String dietExerciseNotes,
        @NotNull LocalDate startDate,
        LocalDate endDate,
        @NotBlank @Size(max = 30) String status
) {
}
