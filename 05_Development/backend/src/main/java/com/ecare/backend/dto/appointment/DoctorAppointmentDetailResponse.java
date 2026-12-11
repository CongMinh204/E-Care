package com.ecare.backend.dto.appointment;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** One appointment as its doctor sees it: patient, check-in and queue, exam note (UC-26) and care note. */
public record DoctorAppointmentDetailResponse(
        Integer appointmentId,
        LocalDateTime start,
        LocalDateTime end,
        String status,
        LocalDateTime checkInTime,
        Integer queueNumber,
        LocalDateTime examStartedAt,
        String reason,
        String symptoms,
        ExamVitals vitals,
        String findings,
        String diagnosis,
        String conclusion,
        String advice,
        String frequencyNote,
        LocalDate suggestedReexamDate,
        Integer patientId,
        String patientCode,
        String patientName,
        String gender,
        LocalDate dateOfBirth,
        String patientPhone,
        String doctorName) {
}
