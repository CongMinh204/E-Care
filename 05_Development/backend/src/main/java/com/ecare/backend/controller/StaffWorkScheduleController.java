package com.ecare.backend.controller;

import com.ecare.backend.dto.schedule.DoctorOptionResponse;
import com.ecare.backend.dto.schedule.SaveWeekScheduleRequest;
import com.ecare.backend.dto.schedule.WeekScheduleResponse;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.WorkScheduleService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-23 Manage Doctor Working Schedule (mock-up ST_LichBacSi): Staff enter and change doctors' shifts. */
@RestController
@RequestMapping("/api/staff/doctors")
@RequiredArgsConstructor
public class StaffWorkScheduleController {

    private final WorkScheduleService workScheduleService;

    /** GET /api/staff/doctors: active doctors for the drop-down list. */
    @GetMapping
    public List<DoctorOptionResponse> doctors() {
        return workScheduleService.listDoctors();
    }

    /** GET /api/staff/doctors/{doctorUserId}/work-schedules?week=2026-12-07 */
    @GetMapping("/{doctorUserId}/work-schedules")
    public WeekScheduleResponse week(@PathVariable Integer doctorUserId,
                                     @RequestParam(required = false)
                                     @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate week) {
        return workScheduleService.getWeek(doctorUserId, week);
    }

    /** PUT /api/staff/doctors/{doctorUserId}/work-schedules?week=2026-12-07 with the whole week. */
    @PutMapping("/{doctorUserId}/work-schedules")
    public WeekScheduleResponse saveWeek(@PathVariable Integer doctorUserId,
                                         @RequestParam(required = false)
                                         @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate week,
                                         @Valid @RequestBody SaveWeekScheduleRequest request,
                                         @AuthenticationPrincipal AuthenticatedUser user) {
        return workScheduleService.saveWeek(doctorUserId, week, request, user.userId());
    }
}
