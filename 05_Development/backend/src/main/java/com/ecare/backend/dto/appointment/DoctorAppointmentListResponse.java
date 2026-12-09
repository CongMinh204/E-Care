package com.ecare.backend.dto.appointment;

import java.time.LocalDate;
import java.util.List;

/** "My appointments" (DR_LichKham): today's counters and the appointments of the chosen range. */
public record DoctorAppointmentListResponse(
        LocalDate today,
        long todayTotal,
        long todayCheckedIn,
        long todayCompleted,
        List<AppointmentRow> items) {
}
