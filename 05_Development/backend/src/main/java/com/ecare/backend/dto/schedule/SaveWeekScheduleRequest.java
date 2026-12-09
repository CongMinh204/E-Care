package com.ecare.backend.dto.schedule;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * The whole week as Staff want it: the listed shifts are worked, every other shift of the week is a day off.
 * An empty list means the doctor does not work that week.
 */
public record SaveWeekScheduleRequest(
        @NotNull List<@Valid @NotNull ShiftRequest> shifts) {
}
