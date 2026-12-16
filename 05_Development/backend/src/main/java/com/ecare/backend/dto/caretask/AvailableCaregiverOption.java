package com.ecare.backend.dto.caretask;

/** Caregiver candidate available to take over a task in its scheduled time window. */
public record AvailableCaregiverOption(
        Integer caregiverId,
        String fullName,
        String phone,
        long openTasksOnDate) {
}
