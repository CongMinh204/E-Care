package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.patient.DoctorPatientSummaryResponse;
import com.ecare.backend.dto.patient.PatientAlertResponse;
import com.ecare.backend.dto.live.ResolveAlertRequest;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.DoctorPatientService;
import com.ecare.backend.service.DoctorPatientAlertService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/doctor/patients")
@RequiredArgsConstructor
public class DoctorPatientController {
    private final DoctorPatientService doctorPatientService;
    private final DoctorPatientAlertService doctorPatientAlertService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<DoctorPatientSummaryResponse>>> list(HttpServletRequest request) {
        var patients = doctorPatientService.list(CurrentActor.fromRequest(request));
        return ResponseEntity.ok(
                ApiResponse.<List<DoctorPatientSummaryResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(patients)
                        .build()
        );
    }

    @GetMapping("/{patientId}/alerts")
    public ResponseEntity<ApiResponse<List<PatientAlertResponse>>> alerts(
            @PathVariable Integer patientId, HttpServletRequest request) {
        var alerts = doctorPatientAlertService.list(CurrentActor.fromRequest(request), patientId);
        return ResponseEntity.ok(
                ApiResponse.<List<PatientAlertResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(alerts)
                        .build()
        );
    }

    @GetMapping("/{patientId}/alerts/{alertId}")
    public ResponseEntity<ApiResponse<PatientAlertResponse>> alert(
            @PathVariable Integer patientId, @PathVariable Long alertId, HttpServletRequest request) {
        var alert = doctorPatientAlertService.get(CurrentActor.fromRequest(request), patientId, alertId);
        return ResponseEntity.ok(
                ApiResponse.<PatientAlertResponse>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(alert)
                        .build()
        );
    }

    @PostMapping("/{patientId}/alerts/{alertId}/acknowledge")
    public ResponseEntity<ApiResponse<PatientAlertResponse>> acknowledge(
            @PathVariable Integer patientId, @PathVariable Long alertId, HttpServletRequest request) {
        var alert = doctorPatientAlertService.acknowledge(CurrentActor.fromRequest(request), patientId, alertId);
        return ResponseEntity.ok(
                ApiResponse.<PatientAlertResponse>builder()
                        .success(true)
                        .message("Alert acknowledged")
                        .payload(alert)
                        .build()
        );
    }

    @PostMapping("/{patientId}/alerts/{alertId}/resolve")
    public ResponseEntity<ApiResponse<PatientAlertResponse>> resolve(
            @PathVariable Integer patientId, @PathVariable Long alertId,
            @Valid @RequestBody ResolveAlertRequest body, HttpServletRequest request) {
        var alert = doctorPatientAlertService.resolve(
                CurrentActor.fromRequest(request), patientId, alertId, body.note());
        return ResponseEntity.ok(
                ApiResponse.<PatientAlertResponse>builder()
                        .success(true)
                        .message("Alert resolved")
                        .payload(alert)
                        .build()
        );
    }
}
