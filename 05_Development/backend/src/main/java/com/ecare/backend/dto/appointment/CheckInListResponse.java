package com.ecare.backend.dto.appointment;

import java.time.LocalDate;
import java.util.List;

/** UC-65 (ST_CheckIn): the appointments of one day with counters. */
public record CheckInListResponse(
        LocalDate date,
        long total,
        long checkedIn,
        long waiting,
        List<AppointmentRow> items) {
}
