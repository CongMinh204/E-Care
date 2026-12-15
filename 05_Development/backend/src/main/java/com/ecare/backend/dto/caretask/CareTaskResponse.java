package com.ecare.backend.dto.caretask;

import java.time.LocalDateTime;
import java.util.List;

public record CareTaskResponse(
        Integer id,
        Integer patientId,
        String patientName,
        String patientCode,
        String patientAddress,
        Integer caregiverTaskTypeId,
        String taskName,
        Integer estimatedDurationMin,
        List<Integer> selectedServiceIds,
        List<String> selectedServices,
        Long hourlyRateTotal,
        Double durationHours,
        Long estimatedCost,
        Integer requestedByUserId,
        Integer assignedCaregiverId,
        String assignedCaregiverName,
        String assignedCaregiverPhone,
        LocalDateTime preferredStart,
        LocalDateTime preferredEnd,
        String requestNote,
        String status,
        LocalDateTime checkInRequestedAt,
        LocalDateTime checkInTime,
        LocalDateTime checkOutRequestedAt,
        LocalDateTime checkOutTime,
        boolean isLate,
        long lateMinutes,
        LocalDateTime lateNotifiedAt,
        String customerFeedbackType,
        String customerFeedbackMessage,
        LocalDateTime customerFeedbackAt,
        String taskResult,
        String observations,
        String optionalMeasurements) {
}
