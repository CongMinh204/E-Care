package com.ecare.backend.dto.appointment;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** One appointment as its doctor sees it: patient, check-in, result (UC-26) and care note. */
public record DoctorAppointmentDetailResponse(
        Integer appointmentId,
        LocalDateTime start,
        LocalDateTime end,
        String status,
        LocalDateTime checkInTime,
        String findings,
        String conclusion,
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
