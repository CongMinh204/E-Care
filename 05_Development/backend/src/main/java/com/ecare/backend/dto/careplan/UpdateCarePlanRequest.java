package com.ecare.backend.dto.careplan;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record UpdateCarePlanRequest(
        @NotBlank String treatmentGoals,
        String dietExerciseNotes,
        @NotNull LocalDate startDate,
        LocalDate endDate,
        @NotBlank @Size(max = 30) String status
) {
}
