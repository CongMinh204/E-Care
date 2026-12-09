package com.ecare.backend.dto.schedule;

import com.ecare.backend.entity.ShiftType;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/** One shift the doctor works, as Staff enter it. */
public record ShiftRequest(
        @NotNull LocalDate workDate,
        @NotNull ShiftType shiftType) {
}
