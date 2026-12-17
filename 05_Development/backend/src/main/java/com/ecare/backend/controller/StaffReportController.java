package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.report.DoctorOperationReportResponse;
import com.ecare.backend.dto.report.DoctorPatientsResponse;
import com.ecare.backend.service.DoctorOperationReportService;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff doctor operation report endpoints (UC-49, ST_BaoCaoBacSi). */
@RestController
@RequestMapping("/api/v1/staff/reports")
@RequiredArgsConstructor
public class StaffReportController {

    private final DoctorOperationReportService doctorReportService;

    /** GET /api/v1/staff/reports/doctors?doctorId=1&from=2026-11-15&to=2026-12-14 (ST_BaoCaoBacSi). */
    @GetMapping("/doctors")
    public ResponseEntity<ApiResponse<DoctorOperationReportResponse>> doctors(
            @RequestParam(required = false) Integer doctorId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(ApiResponse.<DoctorOperationReportResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(doctorReportService.getReport(doctorId, from, to))
                .build());
    }

    /** GET /api/v1/staff/reports/doctors/{doctorId}/patients?keyword= (ST_BaoCaoBacSiChiTiet). */
    @GetMapping("/doctors/{doctorId}/patients")
    public ResponseEntity<ApiResponse<DoctorPatientsResponse>> doctorPatients(
            @PathVariable Integer doctorId,
            @RequestParam(required = false) String keyword) {
        return ResponseEntity.ok(ApiResponse.<DoctorPatientsResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(doctorReportService.getDoctorPatients(doctorId, keyword))
                .build());
    }
}
