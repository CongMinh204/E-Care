package com.ecare.backend.dto.device;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** A new watch, optionally assigned to a patient at once (patientId null = free). */
public record CreateDeviceRequest(
        @NotBlank @Size(max = 100)
        @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9_-]*", message = "deviceUid may only contain letters, digits, - and _")
        String deviceUid,
        Integer patientId) {
}
