package com.ecare.backend.dto.appointment;

import java.time.LocalDate;
import java.util.List;

/** The slots of one day; the list is empty when the doctor does not work that day. */
public record DaySlotsResponse(LocalDate date, List<SlotResponse> slots) {
}
