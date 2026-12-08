package com.ecare.backend.dto.appointment;

import java.time.LocalDateTime;

/** One appointment slot inside a doctor's shift; {@code available} is false when it is taken or already past. */
public record SlotResponse(LocalDateTime start, LocalDateTime end, boolean available) {
}
