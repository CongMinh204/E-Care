package com.ecare.backend.dto.caretask;

import java.time.LocalDateTime;
import java.util.List;

public record CaregiverTaskDetailResponse(
        Integer id,
        Integer patientId,
        String patientName,
        String patientCode,
        Integer patientAge,
        String patientAddress,
        String allergies,
        List<String> activeChronicConditions,
        Integer caregiverTaskTypeId,
        String taskName,
        Integer estimatedDurationMin,
        List<Integer> selectedServiceIds,
        List<String> selectedServices,
        Long hourlyRateTotal,
        Double durationHours,
        Long estimatedCost,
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
