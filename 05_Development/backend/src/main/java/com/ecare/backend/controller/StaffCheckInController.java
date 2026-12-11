package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.dto.appointment.CheckInListResponse;
import com.ecare.backend.repository.AppointmentRepository.VisitStage;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.AppointmentCancelService;
import com.ecare.backend.service.CheckInService;
import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-65 Check In Patient (mock-up ST_CheckIn). */
@RestController
@RequestMapping("/api/v1/staff/check-ins")
@RequiredArgsConstructor
public class StaffCheckInController {

    private final CheckInService checkInService;
    private final AppointmentCancelService appointmentCancelService;

    /**
     * GET /api/v1/staff/check-ins?date=2026-12-10&doctorId=1&q=lan&page=0&size=10
     * (today, every doctor, no search and page 0 when empty).
     */
    @GetMapping
    public ResponseEntity<ApiResponse<CheckInListResponse>> list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) Integer doctorId,
            @RequestParam(required = false) VisitStage stage,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok(ApiResponse.<CheckInListResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(checkInService.list(date, doctorId, stage, q, page, size))
                .build());
    }

    /** POST /api/v1/staff/check-ins/{appointmentId}: after the identity check at the desk. */
    @PostMapping("/{appointmentId}")
    public ResponseEntity<ApiResponse<AppointmentRow>> checkIn(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        return ResponseEntity.ok(ApiResponse.<AppointmentRow>builder()
                .success(true)
                .message("Patient checked in")
                .payload(checkInService.checkIn(user, appointmentId, ClientIp.of(http)))
                .build());
    }

    /** POST /api/v1/staff/check-ins/{appointmentId}/no-show: the patient did not come (30 minutes after the start). */
    @PostMapping("/{appointmentId}/no-show")
    public ResponseEntity<ApiResponse<AppointmentRow>> noShow(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        return ResponseEntity.ok(ApiResponse.<AppointmentRow>builder()
                .success(true)
                .message("Appointment marked as no-show")
                .payload(checkInService.markNoShow(user, appointmentId, ClientIp.of(http)))
                .build());
    }

    /** POST /api/v1/staff/check-ins/{appointmentId}/cancel: Staff cancel a booked appointment not checked in yet. */
    @PostMapping("/{appointmentId}/cancel")
    public ResponseEntity<ApiResponse<AppointmentRow>> cancel(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        return ResponseEntity.ok(ApiResponse.<AppointmentRow>builder()
                .success(true)
                .message("Appointment cancelled")
                .payload(appointmentCancelService.cancelByStaff(user, appointmentId, ClientIp.of(http)))
                .build());
    }
}
