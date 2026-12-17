package com.ecare.backend.dto.threshold;

import jakarta.validation.constraints.NotNull;

/** Personal watch thresholds set by the responsible doctor (DR_CauHinhNguong). */
public record SaveThresholdsRequest(
        @NotNull Integer heartRateLow,
        @NotNull Integer heartRateHigh,
        @NotNull Integer spo2Low) {
}
