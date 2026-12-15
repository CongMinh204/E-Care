package com.ecare.backend.dto.schedule;

import com.ecare.backend.entity.WorkSchedule;
import java.time.LocalDate;
import java.time.LocalTime;

/**
 * One working shift of a doctor. {@code appointmentCount} = appointments (Booked or Completed) inside the shift;
 * a shift with appointments cannot be removed.
 */
public record ShiftResponse(
        Integer scheduleId,
        LocalDate workDate,
        String shiftType,
        LocalTime startTime,
        LocalTime endTime,
        int appointmentCount) {

    public static ShiftResponse from(WorkSchedule schedule, int appointmentCount) {
        return new ShiftResponse(schedule.getId(), schedule.getWorkDate(), schedule.getShiftType(),
                schedule.getStartTime(), schedule.getEndTime(), appointmentCount);
    }
}
