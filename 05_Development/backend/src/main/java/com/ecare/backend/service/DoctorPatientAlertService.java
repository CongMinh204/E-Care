package com.ecare.backend.service;

import com.ecare.backend.dto.patient.PatientAlertResponse;
import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class DoctorPatientAlertService {
    private final PatientAccessService patientAccessService;
    private final AlertRepository alertRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public List<PatientAlertResponse> list(CurrentActor actor, Integer patientId) {
        Patient patient = requirePatient(actor, patientId);
        var alerts = alertRepository.findUnresolvedForPatient(patientId);
        String name = userRepository.findById(patient.getUserId()).map(user -> user.getFullName()).orElse(null);
        auditLogService.record(actor.userId(), "VIEW_PATIENT_ALERTS", "Patient", patientId.longValue(),
                "Viewed unresolved patient alerts", actor.ipAddress());
        return alerts.stream().map(alert -> toResponse(patient, name, alert)).toList();
    }

    @Transactional(readOnly = true)
    public PatientAlertResponse get(CurrentActor actor, Integer patientId, Long alertId) {
        Patient patient = requirePatient(actor, patientId);
        Alert alert = findAlert(patientId, alertId);
        auditLogService.record(actor.userId(), "VIEW_ALERT", "Alert", alertId,
                "Viewed patient alert", actor.ipAddress());
        return response(patient, alert);
    }

    @Transactional
    public PatientAlertResponse acknowledge(CurrentActor actor, Integer patientId, Long alertId) {
        Patient patient = requirePatient(actor, patientId);
        findAlert(patientId, alertId);
        int updated = alertRepository.acknowledge(patientId, alertId, patient.getResponsibleDoctorId(),
                userRepository.getReferenceById(actor.userId()));
        if (updated == 0) {
            throw new ApiException(ErrorCode.CONFLICT, "Only an open alert can be acknowledged");
        }
        auditLogService.recordInTransaction(actor.userId(), "ACKNOWLEDGE_ALERT", "Alert", alertId,
                "Acknowledged patient alert", actor.ipAddress());
        return response(patient, findAlert(patientId, alertId));
    }

    @Transactional
    public PatientAlertResponse resolve(CurrentActor actor, Integer patientId, Long alertId, String note) {
        Patient patient = requirePatient(actor, patientId);
        findAlert(patientId, alertId);
        String cleanNote = note == null || note.isBlank() ? null : note.trim();
        int updated = alertRepository.resolve(
                patientId, alertId, patient.getResponsibleDoctorId(),
                userRepository.getReferenceById(actor.userId()), cleanNote);
        if (updated == 0) {
            throw new ApiException(ErrorCode.CONFLICT, "The alert has already been resolved");
        }
        auditLogService.recordInTransaction(actor.userId(), "RESOLVE_ALERT", "Alert", alertId,
                "Resolved patient alert", actor.ipAddress());
        return response(patient, findAlert(patientId, alertId));
    }

    private Patient requirePatient(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireResponsibleDoctor(actor, patient);
        return patient;
    }

    private Alert findAlert(Integer patientId, Long alertId) {
        return alertRepository.findByIdAndPatientPatientId(alertId, patientId)
                .orElseThrow(() -> new ApiException(ErrorCode.ALERT_NOT_FOUND));
    }

    private PatientAlertResponse response(Patient patient, Alert alert) {
        String name = userRepository.findById(patient.getUserId()).map(user -> user.getFullName()).orElse(null);
        return toResponse(patient, name, alert);
    }

    private PatientAlertResponse toResponse(Patient patient, String name, Alert alert) {
        return new PatientAlertResponse(alert.getId(), patient.getPatientId(), patient.getPatientCode(), name,
                alert.getTitle(), alert.getMessage(), alert.getSeverity(), alert.getState(),
                alert.getTriggeredAt(), alert.getResolutionNote());
    }
}
