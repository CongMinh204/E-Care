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
        String patientPhone,
        String requesterName,
        String requesterPhone,
        List<ContactPersonDto> familyContacts,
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
        LocalDateTime checkInRequestedAt,
        LocalDateTime checkInTime,
        LocalDateTime checkOutRequestedAt,
        LocalDateTime checkOutTime,
        String taskResult,
        String observations,
        String optionalMeasurements) {
}
