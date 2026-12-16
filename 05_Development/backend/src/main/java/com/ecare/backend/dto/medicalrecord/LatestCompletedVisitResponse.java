package com.ecare.backend.dto.medicalrecord;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDate;
import java.time.LocalDateTime;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record LatestCompletedVisitResponse(
        Integer appointmentId,
        Integer doctorId,
        String doctorName,
        String specialty,
        LocalDateTime scheduledStart,
        LocalDateTime checkInTime,
        String reason,
        String symptoms,
        String findings,
        String diagnosis,
        String conclusion,
        String advice,
        LocalDate suggestedReexamDate,
        CompletedVisitVitalsResponse vitals
) {
}
