package com.ecare.backend.service;

import com.ecare.backend.dto.patient.DoctorPatientSummaryResponse;
import com.ecare.backend.dto.patient.PatientReviewResponse;
import com.ecare.backend.repository.PatientReviewRepository;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.ChronicConditionRepository;
import com.ecare.backend.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.Period;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DoctorPatientService {
    private final PatientAccessService patientAccessService;
    private final PatientRepository patientRepository;
    private final ChronicConditionRepository conditionRepository;
    private final AppointmentRepository appointmentRepository;
    private final AlertRepository alertRepository;
    private final PatientReviewRepository reviewRepository;
    private final AuditLogService auditLogService;
    private final Clock clinicClock;

    @Transactional(readOnly = true)
    public List<DoctorPatientSummaryResponse> list(CurrentActor actor) {
        Integer doctorId = patientAccessService.requireDoctorId(actor);
        var patients = patientRepository.findSummariesForDoctor(doctorId);
        auditLogService.record(actor.userId(), "VIEW_PATIENT_LIST", "Doctor", doctorId.longValue(),
                "Viewed assigned patients and their clinical summaries", actor.ipAddress());
        if (patients.isEmpty()) {
            return List.of();
        }

        LocalDateTime now = LocalDateTime.now(clinicClock.withZone(AppointmentService.CLINIC_ZONE));
        Map<Integer, List<String>> conditions = new HashMap<>();
        for (var condition : conditionRepository.findActiveForDoctor(doctorId)) {
            Integer patientId = condition.getMedicalRecord().getPatient().getPatientId();
            conditions.computeIfAbsent(patientId, key -> new ArrayList<>()).add(condition.getConditionName());
        }

        Map<Integer, PatientReviewResponse> reviews = new HashMap<>();
        for (var review : reviewRepository.findTodayForDoctor(doctorId, now.toLocalDate())) {
            reviews.put(review.getPatientId(), PatientReviewResponse.from(review));
        }
        Map<Integer, Integer> lastVisitIds = new HashMap<>();
        Map<Integer, LocalDateTime> lastCompleted = new HashMap<>();
        Map<Integer, LocalDateTime> nextBooked = new HashMap<>();
        Map<Integer, LocalDateTime> waiting = new HashMap<>();
        Set<Integer> bookedToday = new HashSet<>();
        for (var appointment : appointmentRepository.findForDoctorPatientList(doctorId, now.toLocalDate().atStartOfDay())) {
            Integer patientId = appointment.getPatient().getPatientId();
            if ("Completed".equals(appointment.getStatus())) {
                lastCompleted.put(patientId, appointment.getScheduledStart());
                lastVisitIds.put(patientId, appointment.getAppointmentId());
            } else {
                if (appointment.getScheduledStart().toLocalDate().equals(now.toLocalDate())) {
                    bookedToday.add(patientId);
                    if (appointment.getCheckInTime() != null) {
                        waiting.putIfAbsent(patientId, appointment.getScheduledStart());
                    }
                }
                if (!appointment.getScheduledStart().isBefore(now)) {
                    nextBooked.putIfAbsent(patientId, appointment.getScheduledStart());
                }
            }
        }

        Map<Integer, AlertRepository.PatientSeverity> alerts = new HashMap<>();
        for (var summary : alertRepository.findUnresolvedSummaryForDoctor(doctorId)) {
            alerts.put(summary.getPatientId(), summary);
        }
        return patients.stream().map(patient -> {
            var summary = alerts.get(patient.patientId());
            Integer age = patient.dateOfBirth() == null ? null
                    : Period.between(patient.dateOfBirth(), now.toLocalDate()).getYears();
            return new DoctorPatientSummaryResponse(
                    patient.patientId(), patient.patientCode(), patient.fullName(), patient.phone(),
                    patient.gender(), age, conditions.getOrDefault(patient.patientId(), List.of()),
                    lastCompleted.get(patient.patientId()), nextBooked.get(patient.patientId()),
                    bookedToday.contains(patient.patientId()),
                    summary != null && summary.getCriticalCount() > 0,
                    summary != null && summary.getWarningCount() > 0,
                    summary != null && summary.getOpenCount() > 0,
                    summary != null && summary.getAcknowledgedCount() > 0,
                    waiting.get(patient.patientId()), lastVisitIds.get(patient.patientId()),
                    reviews.get(patient.patientId()));
        }).toList();
    }
}
