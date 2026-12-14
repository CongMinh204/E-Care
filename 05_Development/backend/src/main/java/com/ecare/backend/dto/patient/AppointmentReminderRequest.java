package com.ecare.backend.dto.patient;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record AppointmentReminderRequest(
        @NotNull LocalDate date,
        LocalDateTime bookedAt,
        @Size(max = 160) String note
) {}
