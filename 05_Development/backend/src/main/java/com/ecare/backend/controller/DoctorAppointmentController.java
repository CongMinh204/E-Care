package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.appointment.DoctorAppointmentDetailResponse;
import com.ecare.backend.dto.appointment.DoctorAppointmentListResponse;
import com.ecare.backend.dto.appointment.RecordResultRequest;
import com.ecare.backend.dto.appointment.SaveCareNoteRequest;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.DoctorAppointmentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The doctor's medical appointments (DR_LichKham), result (UC-26, DR_KetQuaKham) and care note (DR_GhiChu). */
@RestController
@RequestMapping("/api/v1/doctor/appointments")
@RequiredArgsConstructor
public class DoctorAppointmentController {

    private final DoctorAppointmentService doctorAppointmentService;

    /** GET /api/v1/doctor/appointments?range=TODAY|WEEK|ALL (today when empty). */
    @GetMapping
    public ResponseEntity<ApiResponse<DoctorAppointmentListResponse>> list(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "TODAY") DoctorAppointmentService.Range range) {
        return ok(doctorAppointmentService.list(user, range));
    }

    @GetMapping("/{appointmentId}")
    public ResponseEntity<ApiResponse<DoctorAppointmentDetailResponse>> detail(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.detail(user, appointmentId, ClientIp.of(http)));
    }

    @PutMapping("/{appointmentId}/result")
    public ResponseEntity<ApiResponse<DoctorAppointmentDetailResponse>> recordResult(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            @Valid @RequestBody RecordResultRequest request,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.recordResult(user, appointmentId, request, ClientIp.of(http)));
    }

    @PutMapping("/{appointmentId}/care-note")
    public ResponseEntity<ApiResponse<DoctorAppointmentDetailResponse>> saveCareNote(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            @Valid @RequestBody SaveCareNoteRequest request,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.saveCareNote(user, appointmentId, request, ClientIp.of(http)));
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T payload) {
        return ResponseEntity.ok(ApiResponse.<T>builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());
    }
}
