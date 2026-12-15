package com.ecare.backend.dto.catalog;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateCaregiverTaskTypeRequest(
        @NotBlank @Size(max = 200) String taskName,
        String description,
        @Min(1) Integer estimatedDurationMin,
        @Min(1000) Long hourlyRate) {
}
