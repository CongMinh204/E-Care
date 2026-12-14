package com.ecare.backend.dto.caretask;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Optional customer feedback / issue report on a caregiver task (e.g. NOT_ARRIVED, LATE, QUALITY_ISSUE, SATISFIED, OTHER). */
public record SubmitCareTaskFeedbackRequest(
        @NotBlank(message = "Feedback type is required")
        @Size(max = 40)
        String feedbackType,

        @Size(max = 500, message = "Feedback note must be at most 500 characters")
        String message) {
}
