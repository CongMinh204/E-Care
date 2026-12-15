package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.patient.AssignDoctorRequest;
import com.ecare.backend.dto.report.AssignableDoctorResponse;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.DoctorAssignmentService;
import com.ecare.backend.service.DoctorOperationReportService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Staff change the responsible doctor of patients (BR-01, mock-up ST_DoiBacSi). */
@RestController
@RequestMapping("/api/v1/staff")
@RequiredArgsConstructor
public class StaffDoctorAssignmentController {

    private final DoctorAssignmentService assignmentService;
    private final DoctorOperationReportService reportService;

    /** GET /api/v1/staff/doctors/assignable: active doctors with their patient counts. */
    @GetMapping("/doctors/assignable")
    public ResponseEntity<ApiResponse<List<AssignableDoctorResponse>>> assignable() {
        return ResponseEntity.ok(ApiResponse.<List<AssignableDoctorResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(reportService.listAssignableDoctors())
                .build());
    }

    /** PUT /api/v1/staff/patients/doctor-assignment {patientIds, newDoctorId}: payload is the number moved. */
    @PutMapping("/patients/doctor-assignment")
    public ResponseEntity<ApiResponse<Integer>> assign(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody AssignDoctorRequest request,
            HttpServletRequest http) {
        int moved = assignmentService.assign(user.userId(), request, ClientIp.of(http));
        return ResponseEntity.ok(ApiResponse.<Integer>builder()
                .success(true)
                .message("Responsible doctor changed")
                .payload(moved)
                .build());
    }
}
