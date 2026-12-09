package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.caretask.CareTaskResponse;
import com.ecare.backend.dto.caretask.CaregiverTaskDetailResponse;
import com.ecare.backend.dto.caretask.SaveCareTaskResultRequest;
import com.ecare.backend.service.CaregiverTaskService;
import com.ecare.backend.service.CurrentActor;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Caregiver task execution endpoints (UC-31, UC-32, UC-33: CG_CongViec, CG_ThucHienCongViec). */
@RestController
@RequestMapping("/api/v1/caregiver/tasks")
@RequiredArgsConstructor
public class CaregiverTaskExecutionController {

    private final CaregiverTaskService caregiverTaskService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<CareTaskResponse>>> list(
            @RequestParam(defaultValue = "active") String tab,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        List<CareTaskResponse> items = caregiverTaskService.listForCaregiver(tab, actor);
        return ResponseEntity.ok(ApiResponse.<List<CareTaskResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(items)
                .build());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<CaregiverTaskDetailResponse>> detail(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskDetailResponse detail = caregiverTaskService.getDetailForCaregiver(id, actor);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskDetailResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(detail)
                .build());
    }

    @PostMapping("/{id}/check-in")
    public ResponseEntity<ApiResponse<CaregiverTaskDetailResponse>> checkIn(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskDetailResponse updated = caregiverTaskService.checkIn(id, actor);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskDetailResponse>builder()
                .success(true)
                .message("Checked in successfully")
                .payload(updated)
                .build());
    }

    @PutMapping("/{id}/result")
    public ResponseEntity<ApiResponse<CaregiverTaskDetailResponse>> saveResult(
            @PathVariable Integer id,
            @RequestBody SaveCareTaskResultRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskDetailResponse updated = caregiverTaskService.saveResult(id, request, actor);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskDetailResponse>builder()
                .success(true)
                .message("Task result saved")
                .payload(updated)
                .build());
    }

    @PostMapping("/{id}/check-out")
    public ResponseEntity<ApiResponse<CaregiverTaskDetailResponse>> checkOut(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskDetailResponse updated = caregiverTaskService.checkOut(id, actor);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskDetailResponse>builder()
                .success(true)
                .message("Checked out successfully")
                .payload(updated)
                .build());
    }
}
