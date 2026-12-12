package com.ecare.backend.dto.caretask;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

public record CreateCareTaskRequest(
        Integer patientId,
        @NotNull Integer caregiverTaskTypeId,
        @NotNull LocalDateTime preferredStart,
        LocalDateTime preferredEnd,
        String requestNote) {
}
