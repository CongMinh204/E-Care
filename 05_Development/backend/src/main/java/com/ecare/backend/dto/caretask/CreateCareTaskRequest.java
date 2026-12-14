package com.ecare.backend.dto.caretask;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;
import java.util.List;

public record CreateCareTaskRequest(
        Integer patientId,
        Integer caregiverTaskTypeId,
        List<Integer> caregiverTaskTypeIds,
        @NotNull LocalDateTime preferredStart,
        LocalDateTime preferredEnd,
        String requestNote) {

    public CreateCareTaskRequest(
            Integer patientId,
            Integer caregiverTaskTypeId,
            LocalDateTime preferredStart,
            LocalDateTime preferredEnd,
            String requestNote) {
        this(patientId, caregiverTaskTypeId, null, preferredStart, preferredEnd, requestNote);
    }
}
