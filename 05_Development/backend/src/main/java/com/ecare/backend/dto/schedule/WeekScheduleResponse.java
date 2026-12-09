package com.ecare.backend.dto.schedule;

import java.time.LocalDate;
import java.util.List;

/** The working shifts of one doctor in one week (Monday to Sunday). Days without a shift are days off. */
public record WeekScheduleResponse(
        Integer doctorUserId,
        LocalDate weekStart,
        LocalDate weekEnd,
        List<ShiftResponse> shifts) {
}
