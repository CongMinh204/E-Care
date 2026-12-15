package com.ecare.backend.dto.staffalert;

import java.time.LocalDateTime;

/**
 * One row of the staff alert overview: a patient who has alerts.
 * {@code highestSeverity} is the worst severity among the alerts not resolved yet (null when all are resolved).
 */
public record StaffAlertPatientResponse(
        Integer patientId,
        String patientCode,
        String patientName,
        String responsibleDoctorName,
        int openCount,
        int acknowledgedCount,
        int resolvedCount,
        String highestSeverity,
        String latestTitle,
        LocalDateTime latestAt
) {
}
