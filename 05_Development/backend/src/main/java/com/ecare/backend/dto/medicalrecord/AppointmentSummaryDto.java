package com.ecare.backend.dto.medicalrecord;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record AppointmentSummaryDto(
        Integer appointmentId,
        Integer doctorId,
        String doctorName,
        LocalDateTime scheduledStart,
        LocalDateTime scheduledEnd,
        String status,
        String findings,
        String conclusion,
        LocalDate suggestedReexamDate,
        LocalDateTime checkInTime
) {
}
