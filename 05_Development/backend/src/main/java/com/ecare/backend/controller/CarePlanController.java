package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.careplan.CarePlanResponse;
import com.ecare.backend.dto.careplan.CreateCarePlanRequest;
import com.ecare.backend.dto.careplan.UpdateCarePlanRequest;
import com.ecare.backend.service.CarePlanService;
import com.ecare.backend.service.CurrentActor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Endpoints for UC-16 (Manage Care Plan). */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CarePlanController {

    private final CarePlanService carePlanService;

    @GetMapping("/patients/{patientId}/care-plans")
    public ResponseEntity<ApiResponse<List<CarePlanResponse>>> listCarePlans(
            @PathVariable Integer patientId,
            HttpServletRequest httpRequest) {
                
        var carePlans = carePlanService.listCarePlans(CurrentActor.fromRequest(httpRequest), patientId);

        return ResponseEntity.ok(
                ApiResponse.<List<CarePlanResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(carePlans)
                        .build()
        );
    }

    @PostMapping("/patients/{patientId}/care-plans")
    public ResponseEntity<ApiResponse<CarePlanResponse>> createCarePlan(
            @PathVariable Integer patientId,
            @Valid @RequestBody CreateCarePlanRequest body,
            HttpServletRequest httpRequest) {

        var carePlan = carePlanService.createCarePlan(CurrentActor.fromRequest(httpRequest), patientId, body);

        return ResponseEntity.status(HttpStatus.CREATED).body(
                ApiResponse.<CarePlanResponse>builder()
                        .success(true)
                        .message("Created successfully")
                        .payload(carePlan)
                        .build()
        );
    }

    @PutMapping("/care-plans/{carePlanId}")
    public ResponseEntity<ApiResponse<CarePlanResponse>> updateCarePlan(
            @PathVariable Integer carePlanId,
            @Valid @RequestBody UpdateCarePlanRequest body,
            HttpServletRequest httpRequest) {

        var carePlan = carePlanService.updateCarePlan(CurrentActor.fromRequest(httpRequest), carePlanId, body);

        return ResponseEntity.ok(
                ApiResponse.<CarePlanResponse>builder()
                        .success(true)
                        .message("Updated successfully")
                        .payload(carePlan)
                        .build()
        );
    }
}
