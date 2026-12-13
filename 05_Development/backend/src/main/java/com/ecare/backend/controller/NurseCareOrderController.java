package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.careorder.NursingCareOrderDetailResponse;
import com.ecare.backend.dto.careorder.NursingCareOrderResponse;
import com.ecare.backend.dto.careorder.RecordOrderVitalsRequest;
import com.ecare.backend.dto.careorder.SaveOrderResultRequest;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.NursingCareOrderService;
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

/** Nurse care order execution endpoints (UC-59, UC-61, UC-21: NS_YLenh, NS_ThucHienYLenh). */
@RestController
@RequestMapping("/api/v1/nurse/care-orders")
@RequiredArgsConstructor
public class NurseCareOrderController {

    private final NursingCareOrderService nursingCareOrderService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<NursingCareOrderResponse>>> list(
            @RequestParam(defaultValue = "Open") String status,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        List<NursingCareOrderResponse> orders = nursingCareOrderService.listForNurse(status, actor);
        return ResponseEntity.ok(ApiResponse.<List<NursingCareOrderResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(orders)
                .build());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<NursingCareOrderDetailResponse>> detail(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        NursingCareOrderDetailResponse detail = nursingCareOrderService.getDetailForNurse(id, actor);
        return ResponseEntity.ok(ApiResponse.<NursingCareOrderDetailResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(detail)
                .build());
    }

    @PostMapping("/{id}/check-in")
    public ResponseEntity<ApiResponse<NursingCareOrderDetailResponse>> checkIn(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        NursingCareOrderDetailResponse updated = nursingCareOrderService.checkIn(id, actor);
        return ResponseEntity.ok(ApiResponse.<NursingCareOrderDetailResponse>builder()
                .success(true)
                .message("Checked in successfully")
                .payload(updated)
                .build());
    }

    @PostMapping("/{id}/vitals")
    public ResponseEntity<ApiResponse<NursingCareOrderDetailResponse>> recordVitals(
            @PathVariable Integer id,
            @RequestBody RecordOrderVitalsRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        NursingCareOrderDetailResponse updated = nursingCareOrderService.recordVitals(id, request, actor);
        return ResponseEntity.ok(ApiResponse.<NursingCareOrderDetailResponse>builder()
                .success(true)
                .message("Vital signs recorded")
                .payload(updated)
                .build());
    }

    @PostMapping("/{id}/doses/{doseId}/confirm")
    public ResponseEntity<ApiResponse<NursingCareOrderDetailResponse>> confirmDose(
            @PathVariable Integer id,
            @PathVariable Long doseId,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        NursingCareOrderDetailResponse updated = nursingCareOrderService.confirmDose(id, doseId, actor);
        return ResponseEntity.ok(ApiResponse.<NursingCareOrderDetailResponse>builder()
                .success(true)
                .message("Medication dose confirmed")
                .payload(updated)
                .build());
    }

    @PutMapping("/{id}/result")
    public ResponseEntity<ApiResponse<NursingCareOrderDetailResponse>> saveResult(
            @PathVariable Integer id,
            @RequestBody SaveOrderResultRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        NursingCareOrderDetailResponse updated = nursingCareOrderService.saveResult(id, request, actor);
        return ResponseEntity.ok(ApiResponse.<NursingCareOrderDetailResponse>builder()
                .success(true)
                .message("Order result saved")
                .payload(updated)
                .build());
    }

    @PostMapping("/{id}/check-out")
    public ResponseEntity<ApiResponse<NursingCareOrderDetailResponse>> checkOut(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        NursingCareOrderDetailResponse updated = nursingCareOrderService.checkOut(id, actor);
        return ResponseEntity.ok(ApiResponse.<NursingCareOrderDetailResponse>builder()
                .success(true)
                .message("Care order completed")
                .payload(updated)
                .build());
    }
}
