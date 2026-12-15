package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.live.CreateSymptomReportRequest;
import com.ecare.backend.dto.live.ReplySymptomReportRequest;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.SymptomReportService;
import com.ecare.backend.service.SymptomStore;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * UC-44 Report Symptom, UC-45 Respond to Symptom Report, UC-46 View Symptom History.
 * Each report: id, patientId, patientCode, patientName, symptoms[], severity, dangerous, note, createdAt,
 * status (SENT | REPLIED), reply { doctor, message, at } or null.
 */
@RestController
@RequestMapping("/api/v1/symptom-reports")
@RequiredArgsConstructor
public class SymptomReportController {

    private final SymptomReportService symptomReportService;

    /** GET /api/v1/symptom-reports (newest first) */
    @GetMapping
    public ResponseEntity<ApiResponse<List<SymptomStore.Report>>> list(HttpServletRequest httpRequest) {
        var reports = symptomReportService.list(CurrentActor.fromRequest(httpRequest));
        return ok(reports, "Request successful");
    }

    /** POST /api/v1/symptom-reports (Elderly) */
    @PostMapping
    public ResponseEntity<ApiResponse<SymptomStore.Report>> create(
            @Valid @RequestBody CreateSymptomReportRequest request, HttpServletRequest httpRequest) {
        var report = symptomReportService.create(CurrentActor.fromRequest(httpRequest), request);
        return ok(report, "Symptom report sent");
    }

    /** POST /api/v1/symptom-reports/{id}/reply (the responsible doctor) */
    @PostMapping("/{reportId}/reply")
    public ResponseEntity<ApiResponse<SymptomStore.Report>> reply(
            @PathVariable long reportId, @Valid @RequestBody ReplySymptomReportRequest request,
            HttpServletRequest httpRequest) {
        var report = symptomReportService.reply(CurrentActor.fromRequest(httpRequest), reportId, request.message());
        return ok(report, "Reply sent");
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T payload, String message) {
        return ResponseEntity.ok(ApiResponse.<T>builder().success(true).message(message).payload(payload).build());
    }
}
