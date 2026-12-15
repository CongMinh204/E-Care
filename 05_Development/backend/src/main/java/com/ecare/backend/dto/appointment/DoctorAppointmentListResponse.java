package com.ecare.backend.dto.appointment;

import java.time.LocalDate;
import java.util.List;

/**
 * "My appointments" (DR_LichKham): today's counters, today's queue (checked in and not completed: in exam
 * first, then by queue number) and the appointments of the chosen range.
 *
 * <p>{@code items} is one page of the list (search and paging are done by the back end): {@code page} counts
 * from 0, {@code totalItems} and {@code totalPages} count every matching appointment.
 */
public record DoctorAppointmentListResponse(
        LocalDate today,
        long todayTotal,
        long todayCheckedIn,
        long todayCompleted,
        List<AppointmentRow> queue,
        List<AppointmentRow> items,
        int page,
        int size,
        long totalItems,
        int totalPages) {
}
