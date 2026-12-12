package com.ecare.backend.dto.catalog;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateCaregiverTaskTypeRequest(
        @NotBlank @Size(max = 200) String taskName,
        String description,
        @NotNull @Min(1) Integer estimatedDurationMin,
        @NotNull Boolean isActive) {
}
