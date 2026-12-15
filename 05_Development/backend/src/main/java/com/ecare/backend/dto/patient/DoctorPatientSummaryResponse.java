package com.ecare.backend.dto.patient;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDateTime;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record DoctorPatientSummaryResponse(
        Integer patientId,
        String patientCode,
        String fullName,
        String phone,
        String gender,
        Integer age,
        List<String> activeConditions,
        LocalDateTime lastCompletedAt,
        LocalDateTime nextBookedAt,
        boolean hasBookedToday,
        boolean hasCriticalAlert,
        boolean hasWarningAlert,
        boolean hasOpenAlert,
        boolean hasAcknowledgedAlert,
        LocalDateTime waitingScheduledAt,
        Integer lastCompletedAppointmentId,
        PatientReviewResponse review
) {
}
