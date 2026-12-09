package com.ecare.backend.entity;

import java.time.LocalTime;

/**
 * The two fixed shifts of a doctor's working day (column WorkSchedule.shift_type).
 * The hours follow the mock-up: morning 07:00-11:30, afternoon 13:00-17:00.
 */
public enum ShiftType {
    Morning(LocalTime.of(7, 0), LocalTime.of(11, 30)),
    Afternoon(LocalTime.of(13, 0), LocalTime.of(17, 0));

    private final LocalTime startTime;
    private final LocalTime endTime;

    ShiftType(LocalTime startTime, LocalTime endTime) {
        this.startTime = startTime;
        this.endTime = endTime;
    }

    public LocalTime getStartTime() {
        return startTime;
    }

    public LocalTime getEndTime() {
        return endTime;
    }
}
