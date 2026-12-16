package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.threshold.PatientThresholdResponse;
import com.ecare.backend.dto.threshold.SaveThresholdsRequest;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.DoctorThresholdService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Personal watch thresholds of the doctor's patients (UC-17, DR_CauHinhNguong). */
@RestController
@RequestMapping("/api/v1/doctor/thresholds")
@RequiredArgsConstructor
public class DoctorThresholdController {
    private final DoctorThresholdService thresholdService;

    /** GET /api/v1/doctor/thresholds: the doctor's patients, their watch and thresholds. */
    @GetMapping
    public ResponseEntity<ApiResponse<List<PatientThresholdResponse>>> list(HttpServletRequest http) {
        return ok(thresholdService.list(CurrentActor.fromRequest(http)));
    }

    @GetMapping("/{patientId}")
    public ResponseEntity<ApiResponse<PatientThresholdResponse>> get(@PathVariable Integer patientId,
                                                                     HttpServletRequest http) {
        return ok(thresholdService.get(CurrentActor.fromRequest(http), patientId));
    }

    @PutMapping("/{patientId}")
    public ResponseEntity<ApiResponse<PatientThresholdResponse>> save(@PathVariable Integer patientId,
                                                                      @Valid @RequestBody SaveThresholdsRequest request,
                                                                      HttpServletRequest http) {
        return ok(thresholdService.save(CurrentActor.fromRequest(http), patientId, request));
    }

    /** DELETE /api/v1/doctor/thresholds/{patientId}: back to the default thresholds. */
    @DeleteMapping("/{patientId}")
    public ResponseEntity<ApiResponse<PatientThresholdResponse>> reset(@PathVariable Integer patientId,
                                                                       HttpServletRequest http) {
        return ok(thresholdService.reset(CurrentActor.fromRequest(http), patientId));
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T payload) {
        return ResponseEntity.ok(ApiResponse.<T>builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());
    }
}
