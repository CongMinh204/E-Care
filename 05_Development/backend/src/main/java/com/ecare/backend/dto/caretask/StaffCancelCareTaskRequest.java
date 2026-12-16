package com.ecare.backend.dto.caretask;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request payload for Staff to cancel an Assigned caregiver task due to no-show or operational incident. */
public record StaffCancelCareTaskRequest(
        @NotBlank(message = "Cancellation reason is required")
        @Size(max = 500, message = "Reason must be at most 500 characters")
        String reason) {
}
