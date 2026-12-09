package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.schedule.WeekScheduleResponse;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.WorkScheduleService;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** "My Working Schedule" (mock-up DR_LichLamViec): the logged-in doctor views their shifts, read only. */
@RestController
@RequestMapping("/api/v1/doctor/work-schedules")
@RequiredArgsConstructor
public class DoctorWorkScheduleController {

    private final WorkScheduleService workScheduleService;

    /** GET /api/v1/doctor/work-schedules?week=2026-12-07 (any day of the week; this week when empty). */
    @GetMapping
    public ResponseEntity<ApiResponse<WeekScheduleResponse>> myWeek(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate week) {
        var schedule = workScheduleService.getWeek(user.userId(), week);

        return ResponseEntity.ok(
                ApiResponse.<WeekScheduleResponse>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(schedule)
                        .build()
        );
    }
}
