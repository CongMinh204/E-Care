package com.ecare.backend.dto.appointment;

import java.time.LocalDate;
import java.util.List;

/**
 * UC-65 (ST_CheckIn): the appointments of one day with one counter per step of the visit (the check-in tabs).
 * The counters count the whole day of the chosen doctor; {@code items} is one page of the chosen tab.
 *
 * <p>{@code items} is one page of the list (search and paging are done by the back end): {@code page} counts
 * from 0, {@code totalItems} and {@code totalPages} count every matching appointment.
 */
public record CheckInListResponse(
        LocalDate date,
        long total,
        long notArrived,
        long waiting,
        long inExam,
        long completed,
        long noShow,
        List<AppointmentRow> items,
        int page,
        int size,
        long totalItems,
        int totalPages) {
}
