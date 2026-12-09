package com.ecare.backend.dto.caretask;

import java.time.LocalDateTime;

public record CareTaskResponse(
        Integer id,
        Integer patientId,
        String patientName,
        String patientCode,
        String patientAddress,
        Integer caregiverTaskTypeId,
        String taskName,
        Integer estimatedDurationMin,
        Integer requestedByUserId,
        Integer assignedCaregiverId,
        String assignedCaregiverName,
        LocalDateTime preferredStart,
        LocalDateTime preferredEnd,
        String requestNote,
        String status,
        LocalDateTime checkInTime,
        LocalDateTime checkOutTime,
        String taskResult,
        String observations,
        String optionalMeasurements) {
}
