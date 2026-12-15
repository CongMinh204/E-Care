package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.medication.MedicationAdherenceResponse;
import com.ecare.backend.dto.medication.MedicationDoseResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.MedicationDoseService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.List;

/** Endpoints for UC-20 (Schedule), UC-21 (Confirm Intake), and UC-22 (Adherence). */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class MedicationDoseController {

    private final MedicationDoseService medicationDoseService;

    /**
     *  Xem lịch uống thuốc 
     * @param from
     * @param to
     */
    @GetMapping("/patients/{patientId}/medication-doses")
    public ResponseEntity<ApiResponse<List<MedicationDoseResponse>>> listDoses(
            @PathVariable Integer patientId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            HttpServletRequest httpRequest) {

        var doses = medicationDoseService.listDoses(CurrentActor.fromRequest(httpRequest), patientId, from, to);

        return ResponseEntity.ok(
                ApiResponse.<List<MedicationDoseResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(doses)
                        .build()
        );
    }

    @PostMapping("/medication-doses/{doseId}/confirm")
    public ResponseEntity<ApiResponse<MedicationDoseResponse>> confirmDose(
            @PathVariable Long doseId,
            HttpServletRequest httpRequest) {
                
        var dose = medicationDoseService.confirmDose(CurrentActor.fromRequest(httpRequest), doseId);

        return ResponseEntity.ok(
                ApiResponse.<MedicationDoseResponse>builder()
                        .success(true)
                        .message("Updated successfully")
                        .payload(dose)
                        .build()
        );
    }

    /**
     *   Thốn kê bệnh nhân có uống thuốc theo lịch ko 
     * 
     */
    @GetMapping("/patients/{patientId}/medication-adherence")
    public ResponseEntity<ApiResponse<MedicationAdherenceResponse>> getAdherence(
            @PathVariable Integer patientId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(defaultValue = "false") boolean allTime,
            HttpServletRequest httpRequest) {
        var actor = CurrentActor.fromRequest(httpRequest);
        var adherence = allTime
                ? medicationDoseService.getAdherence(actor, patientId, from, to, true)
                : medicationDoseService.getAdherence(actor, patientId, from, to);

        return ResponseEntity.ok(
                ApiResponse.<MedicationAdherenceResponse>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(adherence)
                        .build()
        );
    }
}
