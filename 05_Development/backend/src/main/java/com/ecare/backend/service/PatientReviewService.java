package com.ecare.backend.service;

import com.ecare.backend.dto.patient.PatientReviewResponse;
import com.ecare.backend.dto.patient.ReviewReference;
import com.ecare.backend.dto.patient.SaveReviewRequest;
import com.ecare.backend.entity.PatientReview;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.PatientReviewRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Transactional
public class PatientReviewService {
    private final PatientRepository patients;
    private final PatientAccessService access;
    private final AppointmentRepository appointments;
    private final PatientReviewRepository reviews;
    private final AuditLogService auditLog;
    private final Clock clinicClock;

    private record Today(Integer doctorId, LocalDateTime now, PatientReview review) {}

    // Lock the patient first, even when a review row does not yet exist.
    private Today lockToday(CurrentActor actor, Integer patientId) {
        var patient = patients.findByIdForUpdate(patientId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        var doctorId = access.requireResponsibleDoctor(actor, patient);
        var now = LocalDateTime.now(clinicClock.withZone(AppointmentService.CLINIC_ZONE)).withNano(0);
        var review = reviews.findByDoctorIdAndPatientIdAndReviewDate(doctorId, patientId, now.toLocalDate());
        return new Today(doctorId, now, review.orElse(null));
    }

    public PatientReviewResponse save(CurrentActor actor, Integer patientId, SaveReviewRequest request) {
        var today = lockToday(actor, patientId);
        PatientReview review;
        if (request.reviewId() == null) {
            if (today.review() != null) throw new ApiException(ErrorCode.REVIEW_CHANGED);
            var visit = appointments.findLatestCompletedForPatient(patientId)
                    .orElseThrow(() -> new ApiException(ErrorCode.REVIEW_VISIT_CHANGED));
            if (!visit.getAppointmentId().equals(request.appointmentId())) {
                throw new ApiException(ErrorCode.REVIEW_VISIT_CHANGED);
            }
            review = new PatientReview();
            review.setDoctorId(today.doctorId());
            review.setPatientId(patientId);
            review.setAppointment(visit);
            review.setReviewDate(today.now().toLocalDate());
            review.setPinnedAt(today.now());
        } else {
            review = requireCurrent(today, new ReviewReference(request.reviewId(), request.version()));
            if (review.getCompletedAt() != null) throw new ApiException(ErrorCode.REVIEW_CHANGED);
            if (!review.getAppointment().getAppointmentId().equals(request.appointmentId())) {
                throw new ApiException(ErrorCode.REVIEW_VISIT_CHANGED);
            }
        }
        review.setNote(request.note() == null ? null : request.note().strip());
        return persist(actor, review, request.reviewId() == null ? "PIN_REVIEW" : "EDIT_REVIEW");
    }

    public PatientReviewResponse complete(CurrentActor actor, Integer patientId, ReviewReference reference) {
        var today = lockToday(actor, patientId);
        var review = requireCurrent(today, reference);
        if (review.getCompletedAt() != null) throw new ApiException(ErrorCode.REVIEW_CHANGED);
        review.setCompletedAt(today.now());
        return persist(actor, review, "COMPLETE_REVIEW");
    }

    public PatientReviewResponse reopen(CurrentActor actor, Integer patientId, ReviewReference reference) {
        var review = requireCurrent(lockToday(actor, patientId), reference);
        if (review.getCompletedAt() == null) throw new ApiException(ErrorCode.REVIEW_CHANGED);
        review.setCompletedAt(null);
        return persist(actor, review, "REOPEN_REVIEW");
    }

    public ReviewReference remove(CurrentActor actor, Integer patientId, ReviewReference reference) {
        var review = requireCurrent(lockToday(actor, patientId), reference);
        if (review.getCompletedAt() != null) throw new ApiException(ErrorCode.REVIEW_CHANGED);
        reviews.delete(review);
        audit(actor, review, "UNPIN_REVIEW");
        return reference;
    }

    private PatientReview requireCurrent(Today today, ReviewReference reference) {
        var review = today.review();
        if (review == null || !review.getReviewId().equals(reference.reviewId())
                || !review.getVersion().equals(reference.version())) {
            throw new ApiException(ErrorCode.REVIEW_CHANGED);
        }
        var visit = review.getAppointment();
        if (!visit.getPatient().getPatientId().equals(review.getPatientId()) || !"Completed".equals(visit.getStatus())) {
            throw new ApiException(ErrorCode.REVIEW_VISIT_CHANGED);
        }
        return review;
    }

    private PatientReviewResponse persist(CurrentActor actor, PatientReview review, String action) {
        reviews.saveAndFlush(review);
        audit(actor, review, action);
        return PatientReviewResponse.from(review);
    }

    private void audit(CurrentActor actor, PatientReview review, String action) {
        auditLog.recordInTransaction(actor.userId(), action, "PatientReview", review.getReviewId(),
                "Patient " + review.getPatientId(), actor.ipAddress());
    }
}
