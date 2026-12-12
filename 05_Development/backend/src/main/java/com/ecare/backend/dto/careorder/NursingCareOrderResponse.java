package com.ecare.backend.dto.careorder;

import java.time.LocalDateTime;

public record NursingCareOrderResponse(
        Integer id,
        Integer patientId,
        String patientName,
        String patientCode,
        String patientAddress,
        Integer doctorId,
        String doctorName,
        Integer assignedNurseId,
        String assignedNurseName,
        String orderTitle,
        String orderType,
        String instructions,
        LocalDateTime scheduledStart,
        LocalDateTime scheduledEnd,
        boolean requiresVitals,
        boolean requiresMedAdmin,
        String status,
        LocalDateTime checkInTime,
        LocalDateTime checkOutTime,
        String resultNotes,
        String medicationAdminRecord) {
}
