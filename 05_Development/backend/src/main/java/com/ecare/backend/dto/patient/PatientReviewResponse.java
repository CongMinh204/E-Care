package com.ecare.backend.dto.patient;

import com.ecare.backend.entity.PatientReview;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDateTime;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PatientReviewResponse(Long reviewId, Long version, Integer appointmentId,
                                    LocalDateTime visitAt, LocalDateTime pinnedAt,
                                    String note, LocalDateTime completedAt) {
    public static PatientReviewResponse from(PatientReview review) {
        var visit = review.getAppointment();
        return new PatientReviewResponse(review.getReviewId(), review.getVersion(),
                visit.getAppointmentId(), visit.getScheduledStart(), review.getPinnedAt(),
                review.getNote(), review.getCompletedAt());
    }
}
