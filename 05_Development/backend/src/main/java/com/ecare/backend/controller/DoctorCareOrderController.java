package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.careorder.CreateNursingCareOrderRequest;
import com.ecare.backend.dto.careorder.DoctorPatientOption;
import com.ecare.backend.dto.careorder.NursingCareOrderDetailResponse;
import com.ecare.backend.dto.careorder.NursingCareOrderResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.NursingCareOrderService;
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
import org.springframework.web.bind.annotation.RestController;

/** Doctor nursing care order endpoints (UC-58, DR_TaoYLenh). */
@RestController
@RequestMapping("/api/v1/doctor/care-orders")
@RequiredArgsConstructor
public class DoctorCareOrderController {

    private final NursingCareOrderService nursingCareOrderService;

    @GetMapping("/patients")
    public ResponseEntity<ApiResponse<List<DoctorPatientOption>>> listResponsiblePatients(
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        List<DoctorPatientOption> patients = nursingCareOrderService.listResponsiblePatients(actor);
        return ResponseEntity.ok(ApiResponse.<List<DoctorPatientOption>>builder()
                .success(true)
                .message("Request successful")
                .payload(patients)
                .build());
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<NursingCareOrderResponse>>> list(HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        List<NursingCareOrderResponse> orders = nursingCareOrderService.listForDoctor(actor);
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
        NursingCareOrderDetailResponse detail = nursingCareOrderService.getDetailForDoctor(id, actor);
        return ResponseEntity.ok(ApiResponse.<NursingCareOrderDetailResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(detail)
                .build());
    }

    @PostMapping
    public ResponseEntity<ApiResponse<NursingCareOrderResponse>> create(
            @Valid @RequestBody CreateNursingCareOrderRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        NursingCareOrderResponse created = nursingCareOrderService.createOrder(request, actor);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<NursingCareOrderResponse>builder()
                        .success(true)
                        .message("Nursing care order created")
                        .payload(created)
                        .build());
    }
}
