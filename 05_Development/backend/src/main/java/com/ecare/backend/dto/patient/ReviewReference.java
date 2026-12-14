package com.ecare.backend.dto.patient;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

public record ReviewReference(@NotNull @Positive Long reviewId, @NotNull @PositiveOrZero Long version) {}
