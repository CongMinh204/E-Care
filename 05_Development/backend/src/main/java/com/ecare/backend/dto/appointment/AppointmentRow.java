package com.ecare.backend.dto.appointment;

import java.time.LocalDateTime;

/**
 * One appointment in the doctor's appointment list (DR_LichKham) and the Staff check-in list (ST_CheckIn).
 * "Checked in" is not a status: it is shown when {@code checkInTime} is set (UC-65).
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
        String doctorName) {
}
