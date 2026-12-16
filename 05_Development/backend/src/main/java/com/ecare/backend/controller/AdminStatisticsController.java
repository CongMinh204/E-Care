package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.statistics.SuspiciousActivityResponse;
import com.ecare.backend.service.SuspiciousActivityService;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-50 View System Statistics (mock-up AD_ThongKe): the unusual events of a period. Read-only. */
@RestController
@RequestMapping("/api/v1/admin/statistics")
@RequiredArgsConstructor
public class AdminStatisticsController {

    private final SuspiciousActivityService suspiciousActivityService;

    /** GET /api/v1/admin/statistics/suspicious?from=2026-12-08&to=2026-12-15 (default: the last 7 days). */
    @GetMapping("/suspicious")
    public ResponseEntity<ApiResponse<SuspiciousActivityResponse>> suspicious(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(ApiResponse.<SuspiciousActivityResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(suspiciousActivityService.report(from, to))
                .build());
    }
}
