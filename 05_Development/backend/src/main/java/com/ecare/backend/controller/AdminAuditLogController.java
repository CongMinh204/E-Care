package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.audit.AuditLogPageResponse;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.AuditLogQueryService;
import com.ecare.backend.service.AuditLogService;
import jakarta.servlet.http.HttpServletRequest;
import com.ecare.backend.dto.audit.AuditLogFilter;
import com.ecare.backend.dto.audit.FailedLoginSummary;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-51 View Audit Log (mock-up AD_NhatKy). The log is read-only: there is no way to change or delete it. */
@RestController
@RequestMapping("/api/v1/admin/audit-logs")
@RequiredArgsConstructor
public class AdminAuditLogController {

    private final AuditLogQueryService queryService;
    private final AuditLogService auditLogService;

    /** GET /api/v1/admin/audit-logs?role=DOCTOR&action=LOGIN&from=2026-12-01&to=2026-12-14&q=lan&page=0&size=20 */
    @GetMapping
    public ResponseEntity<ApiResponse<AuditLogPageResponse>> list(
            @RequestParam(required = false) UserRole role,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime after,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String patient,
            @RequestParam(required = false) Integer accountId,
            @RequestParam(required = false) String ip,
            @RequestParam(required = false) Boolean notResponsible,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok(ApiResponse.<AuditLogPageResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(queryService.search(filterOf(role, action, from, to, after, q, patient, accountId, ip, notResponsible), page, size))
                .build());
    }

    /** GET /api/v1/admin/audit-logs/failed-logins?from=2026-12-01&to=2026-12-14: password guessing overview. */
    @GetMapping("/failed-logins")
    public ResponseEntity<ApiResponse<FailedLoginSummary>> failedLogins(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(ApiResponse.<FailedLoginSummary>builder()
                .success(true)
                .message("Request successful")
                .payload(queryService.failedLogins(from, to))
                .build());
    }

    private static AuditLogFilter filterOf(UserRole role, String action, LocalDate from, LocalDate to,
            LocalDateTime after, String q, String patient, Integer accountId, String ip, Boolean notResponsible) {
        return new AuditLogFilter(role, action, from, to, after, q, patient, accountId, ip,
                Boolean.TRUE.equals(notResponsible));
    }

    /** GET /api/v1/admin/audit-logs/actions?role=DOCTOR: the action codes (of that role, if given) for the filter list. */
    @GetMapping("/actions")
    public ResponseEntity<ApiResponse<List<String>>> actions(@RequestParam(required = false) UserRole role) {
        return ResponseEntity.ok(ApiResponse.<List<String>>builder()
                .success(true)
                .message("Request successful")
                .payload(queryService.listActions(role))
                .build());
    }

    /** GET /api/v1/admin/audit-logs/export: CSV of the lines the filter matches (at most 5000). */
    @GetMapping("/export")
    public ResponseEntity<byte[]> export(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) UserRole role,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime after,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String patient,
            @RequestParam(required = false) Integer accountId,
            @RequestParam(required = false) String ip,
            @RequestParam(required = false) Boolean notResponsible,
            HttpServletRequest http) {
        byte[] csv = queryService.exportCsv(filterOf(role, action, from, to, after, q, patient, accountId, ip, notResponsible));
        auditLogService.record(user.userId(), "EXPORT_AUDIT_LOG", "AuditLog", null,
                "Exported the audit log", ClientIp.of(http));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"audit-log.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }
}
