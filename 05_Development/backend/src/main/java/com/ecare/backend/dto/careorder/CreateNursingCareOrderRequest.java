package com.ecare.backend.dto.careorder;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

public record CreateNursingCareOrderRequest(
        @NotNull Integer patientId,
        @NotBlank @Size(max = 200) String orderTitle,
        @NotBlank @Size(max = 50) String orderType,
        @NotBlank String instructions,
        @NotNull LocalDateTime scheduledStart,
        @NotNull LocalDateTime scheduledEnd,
        boolean requiresVitals,
        boolean requiresMedAdmin) {
}
