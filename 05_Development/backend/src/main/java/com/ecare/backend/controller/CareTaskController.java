package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.caretask.CareTaskResponse;
import com.ecare.backend.dto.caretask.CreateCareTaskRequest;
import com.ecare.backend.dto.caretask.SubmitCareTaskFeedbackRequest;
import com.ecare.backend.service.CaregiverTaskService;
import com.ecare.backend.service.CurrentActor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Caregiver task endpoints for Elderly and Family Member (UC-28, UC-29, UC-34). */
@RestController
@RequestMapping("/api/v1/care-tasks")
@RequiredArgsConstructor
public class CareTaskController {

    private final CaregiverTaskService caregiverTaskService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<CareTaskResponse>>> list(
            @RequestParam(required = false) Integer patientId,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        List<CareTaskResponse> tasks = caregiverTaskService.listForElderlyOrFamily(patientId, actor);
        return ResponseEntity.ok(ApiResponse.<List<CareTaskResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(tasks)
                .build());
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CareTaskResponse>> create(
            @Valid @RequestBody CreateCareTaskRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CareTaskResponse created = caregiverTaskService.createTask(request, actor);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<CareTaskResponse>builder()
                        .success(true)
                        .message("Caregiver task created")
                        .payload(created)
                        .build());
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<CareTaskResponse>> cancel(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CareTaskResponse cancelled = caregiverTaskService.cancelTask(id, actor);
        return ResponseEntity.ok(ApiResponse.<CareTaskResponse>builder()
                .success(true)
                .message("Caregiver task cancelled")
                .payload(cancelled)
                .build());
    }

    @PostMapping("/{id}/confirm-check-in")
    public ResponseEntity<ApiResponse<CareTaskResponse>> confirmCheckIn(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CareTaskResponse updated = caregiverTaskService.confirmCheckIn(id, actor);
        return ResponseEntity.ok(ApiResponse.<CareTaskResponse>builder()
                .success(true)
                .message("Check-in confirmed")
                .payload(updated)
                .build());
    }

    @PostMapping("/{id}/confirm-check-out")
    public ResponseEntity<ApiResponse<CareTaskResponse>> confirmCheckOut(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CareTaskResponse updated = caregiverTaskService.confirmCheckOut(id, actor);
        return ResponseEntity.ok(ApiResponse.<CareTaskResponse>builder()
                .success(true)
                .message("Check-out confirmed")
                .payload(updated)
                .build());
    }

    @PostMapping("/{id}/feedback")
    public ResponseEntity<ApiResponse<CareTaskResponse>> submitFeedback(
            @PathVariable Integer id,
            @Valid @RequestBody SubmitCareTaskFeedbackRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CareTaskResponse updated = caregiverTaskService.submitFeedback(id, request, actor);
        return ResponseEntity.ok(ApiResponse.<CareTaskResponse>builder()
                .success(true)
                .message("Feedback submitted")
                .payload(updated)
                .build());
    }
}
