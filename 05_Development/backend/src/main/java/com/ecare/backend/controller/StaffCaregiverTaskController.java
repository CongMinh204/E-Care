package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.caretask.AvailableCaregiverOption;
import com.ecare.backend.dto.caretask.CaregiverTaskDetailResponse;
import com.ecare.backend.dto.caretask.NotifyLateArrivalRequest;
import com.ecare.backend.dto.caretask.ReassignCaregiverRequest;
import com.ecare.backend.dto.caretask.StaffCancelCareTaskRequest;
import com.ecare.backend.dto.caretask.StaffCareTaskListResponse;
import com.ecare.backend.service.CaregiverTaskService;
import com.ecare.backend.service.CurrentActor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff caregiver task monitoring endpoints (UC-34, ST_CongViec, read-only). */
@RestController
@RequestMapping("/api/v1/staff/caregiver-tasks")
@RequiredArgsConstructor
public class StaffCaregiverTaskController {

    private final CaregiverTaskService caregiverTaskService;

    @GetMapping
    public ResponseEntity<ApiResponse<StaffCareTaskListResponse>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search) {
        StaffCareTaskListResponse payload = caregiverTaskService.listForStaff(status, search);
        return ResponseEntity.ok(ApiResponse.<StaffCareTaskListResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<CaregiverTaskDetailResponse>> detail(@PathVariable Integer id) {
        CaregiverTaskDetailResponse payload = caregiverTaskService.getDetailForStaff(id);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskDetailResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());
    }

    @PostMapping("/{id}/notify-late")
    public ResponseEntity<ApiResponse<CaregiverTaskDetailResponse>> notifyLate(
            @PathVariable Integer id,
            @Valid @RequestBody(required = false) NotifyLateArrivalRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskDetailResponse payload = caregiverTaskService.notifyFamilyOfLateArrival(id, request, actor);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskDetailResponse>builder()
                .success(true)
                .message("Đã gửi thông báo đến muộn cho người cao tuổi và gia đình")
                .payload(payload)
                .build());
    }

    @GetMapping("/{id}/available-caregivers")
    public ResponseEntity<ApiResponse<List<AvailableCaregiverOption>>> availableCaregivers(
            @PathVariable Integer id) {
        List<AvailableCaregiverOption> payload = caregiverTaskService.listAvailableCaregiversForTask(id);
        return ResponseEntity.ok(ApiResponse.<List<AvailableCaregiverOption>>builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());
    }

    @PostMapping("/{id}/reassign")
    public ResponseEntity<ApiResponse<CaregiverTaskDetailResponse>> reassign(
            @PathVariable Integer id,
            @Valid @RequestBody ReassignCaregiverRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskDetailResponse payload = caregiverTaskService.reassignCaregiver(id, request, actor);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskDetailResponse>builder()
                .success(true)
                .message("Đã điều phối người chăm sóc thay thế")
                .payload(payload)
                .build());
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<CaregiverTaskDetailResponse>> cancelByStaff(
            @PathVariable Integer id,
            @Valid @RequestBody StaffCancelCareTaskRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskDetailResponse payload = caregiverTaskService.cancelTaskByStaff(id, request, actor);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskDetailResponse>builder()
                .success(true)
                .message("Đã hủy công việc chăm sóc")
                .payload(payload)
                .build());
    }
}
