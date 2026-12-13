package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.report.OperationReportResponse;
import com.ecare.backend.service.OperationReportService;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff operation report endpoint (UC-49, ST_BaoCao). */
@RestController
@RequestMapping("/api/v1/staff/reports")
@RequiredArgsConstructor
public class StaffReportController {

    private final OperationReportService operationReportService;

    @GetMapping("/operations")
    public ResponseEntity<ApiResponse<OperationReportResponse>> operations(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        OperationReportResponse report = operationReportService.getReport(from, to);
        return ResponseEntity.ok(ApiResponse.<OperationReportResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(report)
                .build());
    }
}
