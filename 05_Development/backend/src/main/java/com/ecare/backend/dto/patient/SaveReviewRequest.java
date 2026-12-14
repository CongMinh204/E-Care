package com.ecare.backend.dto.patient;

import jakarta.validation.constraints.*;

public record SaveReviewRequest(@NotNull @Positive Integer appointmentId,
                                @Size(max = 350) String note,
                                @Positive Long reviewId, @PositiveOrZero Long version) {
    @AssertTrue(message = "Review ID and version must be supplied together")
    public boolean isReferenceValid() {
        return (reviewId == null) == (version == null);
    }
}
