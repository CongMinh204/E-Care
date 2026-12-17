package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.staffalert.StaffAlertDetailResponse;
import com.ecare.backend.dto.staffalert.StaffAlertPatientResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.StaffAlertService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Staff alert screens (UC-39): overview per patient and detail with contact phone numbers. */
@RestController
@RequestMapping("/api/v1/staff/alerts")
@RequiredArgsConstructor
public class StaffAlertController {

    private final StaffAlertService staffAlertService;

    /** GET /api/v1/staff/alerts: one row per patient who has alerts. */
    @GetMapping
    public ResponseEntity<ApiResponse<List<StaffAlertPatientResponse>>> listPatients(HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.<List<StaffAlertPatientResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(staffAlertService.listPatients(CurrentActor.fromRequest(request)))
                .build());
    }

    /** GET /api/v1/staff/alerts/patients/{patientId}: alerts of one patient and who to call. */
    @GetMapping("/patients/{patientId}")
    public ResponseEntity<ApiResponse<StaffAlertDetailResponse>> patientDetail(
            @PathVariable Integer patientId, HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.<StaffAlertDetailResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(staffAlertService.getPatientDetail(CurrentActor.fromRequest(request), patientId))
                .build());
    }
}
