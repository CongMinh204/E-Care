package com.ecare.backend.dto.appointment;

import java.time.LocalDateTime;

/**
 * One appointment in the doctor's appointment list (DR_LichKham) and the Staff check-in list (ST_CheckIn).
 * "Checked in" and "in exam" are not statuses: they come from {@code checkInTime} (UC-65) and
 * {@code examStartedAt}. {@code queueNumber} is the number in the doctor's queue of the day, given at check-in.
 */
public record AppointmentRow(
        Integer appointmentId,
        LocalDateTime start,
        LocalDateTime end,
        String status,
        LocalDateTime checkInTime,
        Integer patientId,
        String patientCode,
        String patientName,
        String patientPhone,
        Integer doctorId,
        String doctorName,
        String reason,
        Integer queueNumber,
        LocalDateTime examStartedAt) {
}
