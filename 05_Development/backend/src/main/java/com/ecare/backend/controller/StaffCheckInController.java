package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.dto.appointment.CheckInListResponse;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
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

    /** GET /api/v1/staff/check-ins?date=2026-12-10&doctorId=1 (today and every doctor when empty). */
    @GetMapping
    public ResponseEntity<ApiResponse<CheckInListResponse>> list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) Integer doctorId) {
        return ResponseEntity.ok(ApiResponse.<CheckInListResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(checkInService.list(date, doctorId))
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
}
