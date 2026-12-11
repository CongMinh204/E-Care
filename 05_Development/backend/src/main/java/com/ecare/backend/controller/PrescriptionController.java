package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.prescription.CreatePrescriptionRequest;
import com.ecare.backend.dto.prescription.PrescriptionResponse;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.PrescriptionService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Endpoints for UC-18 (Create Prescription) and UC-19 (Update or Stop
 * Prescription).
 */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class PrescriptionController {

        private final PrescriptionService prescriptionService;

        @PostMapping("/prescriptions")
        public ResponseEntity<ApiResponse<PrescriptionResponse>> createPrescription(
                        @Valid @RequestBody CreatePrescriptionRequest body,
                        HttpServletRequest httpRequest) {

                var prescription = prescriptionService.createPrescription(CurrentActor.fromRequest(httpRequest), body);

                return ResponseEntity.status(HttpStatus.CREATED).body(
                                ApiResponse.<PrescriptionResponse>builder()
                                                .success(true)
                                                .message("Created successfully")
                                                .payload(prescription)
                                                .build());
        }

        @GetMapping("/patients/{patientId}/prescriptions")
        public ResponseEntity<ApiResponse<List<PrescriptionResponse>>> listPrescriptions(
                        @PathVariable Integer patientId,
                        HttpServletRequest httpRequest) {

                var prescriptions = prescriptionService.listPrescriptions(CurrentActor.fromRequest(httpRequest),
                                patientId);

                return ResponseEntity.ok(
                                ApiResponse.<List<PrescriptionResponse>>builder()
                                                .success(true)
                                                .message("Request successful")
                                                .payload(prescriptions)
                                                .build());
        }

        @GetMapping("/prescriptions/{prescriptionId}")
        public ResponseEntity<ApiResponse<PrescriptionResponse>> getPrescription(
                        @PathVariable Integer prescriptionId,
                        HttpServletRequest httpRequest) {

                var prescription = prescriptionService.getPrescription(CurrentActor.fromRequest(httpRequest),
                                prescriptionId);

                return ResponseEntity.ok(
                                ApiResponse.<PrescriptionResponse>builder()
                                                .success(true)
                                                .message("Request successful")
                                                .payload(prescription)
                                                .build());
        }

        @PutMapping("/prescriptions/{prescriptionId}")
        public ResponseEntity<ApiResponse<PrescriptionResponse>> updatePrescription(
                        @PathVariable Integer prescriptionId,
                        @Valid @RequestBody UpdatePrescriptionRequest body,
                        HttpServletRequest httpRequest) {

                var prescription = prescriptionService.updatePrescription(
                                CurrentActor.fromRequest(httpRequest), prescriptionId, body);

                return ResponseEntity.ok(
                                ApiResponse.<PrescriptionResponse>builder()
                                                .success(true)
                                                .message("Updated successfully")
                                                .payload(prescription)
                                                .build());
        }

        /**
         * Dừng đơn thuốc đang hoạt động và xóa các liều chưa uống trong tương lai 
         * @param prescriptionId 
         * @param httpRequest
         * @return
         */
        @PatchMapping("/prescriptions/{prescriptionId}/stop")
        public ResponseEntity<ApiResponse<PrescriptionResponse>> stopPrescription(
                        @PathVariable Integer prescriptionId,
                        HttpServletRequest httpRequest) {
                                
                var prescription = prescriptionService.stopPrescription(CurrentActor.fromRequest(httpRequest),
                                prescriptionId);

                return ResponseEntity.ok(
                                ApiResponse.<PrescriptionResponse>builder()
                                                .success(true)
                                                .message("Updated successfully")
                                                .payload(prescription)
                                                .build());
        }
}
