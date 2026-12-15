package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.patient.PatientProfileResponse;
import com.ecare.backend.dto.patient.PatientSummaryResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.PatientService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Endpoints for UC-12 (Patient List) and UC-13 (Patient Profile). */
@RestController
@RequestMapping("/api/v1/patients")
@RequiredArgsConstructor
public class PatientController {

    private final PatientService patientService;

    /**
     *  Danh sách tìm kiếm bệnh nhân và xác định người dùng nào gọi API 
     * 
     * @param search :  danh sách tìm kiếm patient theo status 
     * @param status : Active or Inactive 
     * @return
     */
    @GetMapping
    public ResponseEntity<ApiResponse<List<PatientSummaryResponse>>> listPatients(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            HttpServletRequest httpRequest) {

        var patients = patientService.listPatients(CurrentActor.fromRequest(httpRequest), search, status);
        return ResponseEntity.ok(
                ApiResponse.<List<PatientSummaryResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(patients)
                        .build()
        );
    }

    @GetMapping("/{patientId}")
    public ResponseEntity<ApiResponse<PatientProfileResponse>> getPatientProfile(
            @PathVariable Integer patientId,
            HttpServletRequest httpRequest) {

        var patient = patientService.getPatientProfile(CurrentActor.fromRequest(httpRequest), patientId);
        return ResponseEntity.ok(
                ApiResponse.<PatientProfileResponse>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(patient)
                        .build()
        );
    }
}
