package com.ecare.backend.controller;

import com.ecare.backend.dto.patient.PatientProfileResponse;
import com.ecare.backend.dto.patient.PatientSummaryResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.PatientService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Endpoints for UC-12 (Patient List) and UC-13 (Patient Profile). */
@RestController
@RequestMapping("/api/patients")
@RequiredArgsConstructor
public class PatientController {

    private final PatientService patientService;

    @GetMapping
    public List<PatientSummaryResponse> listPatients(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            HttpServletRequest httpRequest) {
        return patientService.listPatients(CurrentActor.fromRequest(httpRequest), search, status);
    }

    @GetMapping("/{patientId}")
    public PatientProfileResponse getPatientProfile(
            @PathVariable Integer patientId,
            HttpServletRequest httpRequest) {
        return patientService.getPatientProfile(CurrentActor.fromRequest(httpRequest), patientId);
    }
}
