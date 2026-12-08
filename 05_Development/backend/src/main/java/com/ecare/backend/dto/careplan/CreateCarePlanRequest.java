package com.ecare.backend.dto.careplan;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record CreateCarePlanRequest(
        @NotBlank String treatmentGoals,
        String dietExerciseNotes,
        @NotNull LocalDate startDate,
        LocalDate endDate
) {
}
