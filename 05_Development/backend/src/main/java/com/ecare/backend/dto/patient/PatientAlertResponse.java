package com.ecare.backend.dto.patient;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDateTime;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PatientAlertResponse(
        Long alertId,
        Integer patientId,
        String patientCode,
        String patientName,
        String title,
        String message,
        String severity,
        String state,
        LocalDateTime triggeredAt,
        String resolutionNote
) {
}
