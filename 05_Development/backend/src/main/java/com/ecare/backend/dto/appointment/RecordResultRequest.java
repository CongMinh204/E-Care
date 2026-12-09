package com.ecare.backend.dto.appointment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** UC-26 Record Appointment Result. Measurements taken during the visit are written in {@code findings}. */
public record RecordResultRequest(
        @NotBlank @Size(max = 8000) String findings,
        @NotBlank @Size(max = 4000) String conclusion) {
}
