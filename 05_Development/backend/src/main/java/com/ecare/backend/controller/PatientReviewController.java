package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.patient.PatientReviewResponse;
import com.ecare.backend.dto.patient.ReviewReference;
import com.ecare.backend.dto.patient.SaveReviewRequest;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.PatientReviewService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/doctor/patients/{patientId}/review")
@RequiredArgsConstructor
public class PatientReviewController {
    private final PatientReviewService reviews;

    @PutMapping
    public ResponseEntity<ApiResponse<PatientReviewResponse>> save(
            @PathVariable Integer patientId, @Valid @RequestBody SaveReviewRequest body, HttpServletRequest request) {
        var review = reviews.save(CurrentActor.fromRequest(request), patientId, body);
        var status = body.reviewId() == null ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(
                ApiResponse.<PatientReviewResponse>builder()
                        .success(true)
                        .message("Review saved")
                        .payload(review)
                        .build()
        );
    }

    @PostMapping("/complete")
    public ResponseEntity<ApiResponse<PatientReviewResponse>> complete(
            @PathVariable Integer patientId, @Valid @RequestBody ReviewReference body, HttpServletRequest request) {
        var review = reviews.complete(CurrentActor.fromRequest(request), patientId, body);
        return ResponseEntity.ok(
                ApiResponse.<PatientReviewResponse>builder()
                        .success(true)
                        .message("Review completed")
                        .payload(review)
                        .build()
        );
    }

    @PostMapping("/reopen")
    public ResponseEntity<ApiResponse<PatientReviewResponse>> reopen(
            @PathVariable Integer patientId, @Valid @RequestBody ReviewReference body, HttpServletRequest request) {
        var review = reviews.reopen(CurrentActor.fromRequest(request), patientId, body);
        return ResponseEntity.ok(
                ApiResponse.<PatientReviewResponse>builder()
                        .success(true)
                        .message("Review reopened")
                        .payload(review)
                        .build()
        );
    }

    @DeleteMapping
    public ResponseEntity<ApiResponse<ReviewReference>> remove(
            @PathVariable Integer patientId, @Valid @ModelAttribute ReviewReference reference, HttpServletRequest request) {
        var removed = reviews.remove(CurrentActor.fromRequest(request), patientId, reference);
        return ResponseEntity.ok(
                ApiResponse.<ReviewReference>builder()
                        .success(true)
                        .message("Review removed")
                        .payload(removed)
                        .build()
        );
    }
}
