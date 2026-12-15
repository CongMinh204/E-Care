package com.ecare.backend.service;

import com.ecare.backend.dto.live.CreateSymptomReportRequest;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * UC-44 Report Symptom, UC-45 Respond, UC-46 View Symptom History (temporary in-memory version).
 * The elderly user reports; the responsible doctor replies; the reply goes only to the elderly user (BR-18, BR-19).
 */
@Service
@RequiredArgsConstructor
public class SymptomReportService {

    private final SymptomStore store;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final PatientAccessService patientAccess;
    private final AuditLogService auditLogService;

    /** Reports the caller may see: own reports, linked patients, the doctor's patients, or all for Staff. */
    @Transactional(readOnly = true)
    public List<SymptomStore.Report> list(CurrentActor actor) {
        // BR-21: opening the symptom reports is an access to medical data.
        auditLogService.record(actor.userId(), AuditLogService.VIEW_SYMPTOM_REPORTS, "SymptomReport", null,
                "Viewed symptom reports", actor.ipAddress());
        return store.list().stream().filter(r -> canView(actor, r)).toList();
    }

    @Transactional(readOnly = true)
    public SymptomStore.Report create(CurrentActor actor, CreateSymptomReportRequest request) {
        if (!actor.isElderly()) {
            throw new ApiException(ErrorCode.FORBIDDEN, "Only the elderly user reports symptoms");
        }
        Patient patient = patientRepository.findByUserId(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient profile not found"));
        return store.create(patient.getPatientId(), patient.getPatientCode(), fullName(patient), request.symptoms(), request.severity(),
                Boolean.TRUE.equals(request.dangerous()), request.note());
    }

    @Transactional(readOnly = true)
    public SymptomStore.Report reply(CurrentActor actor, long reportId, String message) {
        SymptomStore.Report report = store.find(reportId)
                .orElseThrow(() -> new ApiException(ErrorCode.SYMPTOM_REPORT_NOT_FOUND));
        patientAccess.requireResponsibleDoctor(actor, patientAccess.findPatientOrThrow(report.patientId));
        String doctor = userRepository.findById(actor.userId()).map(u -> u.getFullName()).orElse("");
        return store.reply(reportId, doctor, message.trim())
                .orElseThrow(() -> new ApiException(ErrorCode.SYMPTOM_REPORT_NOT_FOUND));
    }

    private boolean canView(CurrentActor actor, SymptomStore.Report report) {
        try {
            patientAccess.requireCanViewPatient(actor, patientAccess.findPatientOrThrow(report.patientId));
            return true;
        } catch (ApiException e) {
            return false;
        }
    }

    private String fullName(Patient patient) {
        return userRepository.findById(patient.getUserId()).map(u -> u.getFullName()).orElse("");
    }
}
