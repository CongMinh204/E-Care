package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.medicalrecord.ChronicConditionResponse;
import com.ecare.backend.dto.medicalrecord.CreateChronicConditionRequest;
import com.ecare.backend.dto.medicalrecord.LatestVitalsResponse;
import com.ecare.backend.dto.medicalrecord.MedicalRecordResponse;
import com.ecare.backend.dto.medicalrecord.UpdateChronicConditionRequest;
import com.ecare.backend.dto.medicalrecord.UpdateMedicalRecordRequest;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.MedicalRecordService;
import com.ecare.backend.service.MedicalRecordPdfService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ContentDisposition;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoints for UC-14 (View Medical Record) and UC-15 (Update Medical History & Chronic Conditions). */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class MedicalRecordController {

    private final MedicalRecordService medicalRecordService;
    private final MedicalRecordPdfService medicalRecordPdfService;

    @GetMapping(value = "/patients/{patientId}/medical-record.pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> getMedicalRecordPdf(
            @PathVariable Integer patientId, HttpServletRequest httpRequest) {
        byte[] pdf = medicalRecordPdfService.export(CurrentActor.fromRequest(httpRequest), patientId);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename("benh-an-ngoai-tru-" + patientId + ".pdf").build().toString())
                .body(pdf);
    }

    @GetMapping("/patients/{patientId}/vitals/latest")
    public ResponseEntity<ApiResponse<LatestVitalsResponse>> getLatestVitals(
            @PathVariable Integer patientId, HttpServletRequest httpRequest) {
        var reading = medicalRecordService.getLatestVitals(CurrentActor.fromRequest(httpRequest), patientId);
        return ResponseEntity.ok(
                ApiResponse.<LatestVitalsResponse>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(reading)
                        .build()
        );
    }

    @GetMapping("/patients/{patientId}/vitals/latest-exam")
    public ResponseEntity<ApiResponse<LatestVitalsResponse>> getLatestExamVitals(
            @PathVariable Integer patientId, HttpServletRequest httpRequest) {
        var reading = medicalRecordService.getLatestExamVitals(CurrentActor.fromRequest(httpRequest), patientId);
        return ResponseEntity.ok(
                ApiResponse.<LatestVitalsResponse>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(reading)
                        .build()
        );
    }

    /**
     *  Lấy bệnh án của bệnh nhân gồm bệnh mãn tính và lịch sử khám 
     * @param patientId
     * @param httpRequest
     * @return
     */
    @GetMapping("/patients/{patientId}/medical-record")
    public ResponseEntity<ApiResponse<MedicalRecordResponse>> getMedicalRecord(
            @PathVariable Integer patientId,
            HttpServletRequest httpRequest) {

        var record = medicalRecordService.getMedicalRecord(CurrentActor.fromRequest(httpRequest), patientId);
        return ResponseEntity.ok(
                ApiResponse.<MedicalRecordResponse>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(record)
                        .build()
        );
    }
    /**
     *  Cập nhật bệnh án 
     * @param patientId
     * @param body
     * @param httpRequest
     * @return
     */
    @PutMapping("/patients/{patientId}/medical-record")
    public ResponseEntity<ApiResponse<MedicalRecordResponse>> updateMedicalRecord(
            @PathVariable Integer patientId,
            @Valid @RequestBody UpdateMedicalRecordRequest body,
            HttpServletRequest httpRequest) {
        var record = medicalRecordService.updateMedicalRecord(
                CurrentActor.fromRequest(httpRequest), patientId, body);

        return ResponseEntity.ok(
                ApiResponse.<MedicalRecordResponse>builder()
                        .success(true)
                        .message("Updated successfully")
                        .payload(record)
                        .build()
        );
    }

    @PostMapping("/patients/{patientId}/chronic-conditions")
    public ResponseEntity<ApiResponse<ChronicConditionResponse>> addChronicCondition(
            @PathVariable Integer patientId,
            @Valid @RequestBody CreateChronicConditionRequest body,
            HttpServletRequest httpRequest) {
                
        var condition = medicalRecordService.addChronicCondition(
                CurrentActor.fromRequest(httpRequest), patientId, body);

        return ResponseEntity.status(HttpStatus.CREATED).body(
                ApiResponse.<ChronicConditionResponse>builder()
                        .success(true)
                        .message("Created successfully")
                        .payload(condition)
                        .build()
        );
    }

    @PutMapping("/chronic-conditions/{conditionId}")
    public ResponseEntity<ApiResponse<ChronicConditionResponse>> updateChronicCondition(
            @PathVariable Integer conditionId,
            @Valid @RequestBody UpdateChronicConditionRequest body,
            HttpServletRequest httpRequest) {
        var condition = medicalRecordService.updateChronicCondition(
                CurrentActor.fromRequest(httpRequest), conditionId, body);

        return ResponseEntity.ok(
                ApiResponse.<ChronicConditionResponse>builder()
                        .success(true)
                        .message("Updated successfully")
                        .payload(condition)
                        .build()
        );
    }
}
