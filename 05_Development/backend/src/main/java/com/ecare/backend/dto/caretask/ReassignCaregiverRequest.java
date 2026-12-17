package com.ecare.backend.dto.caretask;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request payload for Staff to reassign an Assigned caregiver task to another available caregiver. */
public record ReassignCaregiverRequest(
        @NotNull(message = "Caregiver ID is required")
        Integer caregiverId,

        @Size(max = 500, message = "Reason must be at most 500 characters")
        String reason) {
}
