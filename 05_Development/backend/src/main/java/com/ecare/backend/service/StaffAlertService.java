package com.ecare.backend.service;

import com.ecare.backend.dto.staffalert.StaffAlertDetailResponse;
import com.ecare.backend.dto.staffalert.StaffAlertDetailResponse.AlertItem;
import com.ecare.backend.dto.staffalert.StaffAlertDetailResponse.Contact;
import com.ecare.backend.dto.staffalert.StaffAlertDetailResponse.FamilyContact;
import com.ecare.backend.dto.staffalert.StaffAlertPatientResponse;
import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.AlertCodes;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.UserRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Staff alert screens (UC-39 for Staff): an overview with one row per patient who has alerts, and a detail per
 * patient with the alerts and the phone numbers of the patient, the responsible doctor and the linked family.
 */
@Service
@RequiredArgsConstructor
public class StaffAlertService {

    private final AlertRepository alertRepository;
    private final UserRepository userRepository;
    private final DoctorRepository doctorRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final PatientAccessService patientAccessService;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public List<StaffAlertPatientResponse> listPatients(CurrentActor actor) {
        List<Alert> alerts = alertRepository.findAllWithPatientNewestFirst();

        // Newest first, so the first alert of each group is the latest one.
        Map<Integer, List<Alert>> byPatient = new LinkedHashMap<>();
        for (Alert alert : alerts) {
            byPatient.computeIfAbsent(alert.getPatient().getPatientId(), id -> new ArrayList<>()).add(alert);
        }

        List<Patient> patients = byPatient.values().stream().map(list -> list.get(0).getPatient()).toList();
        Map<Integer, User> users = userRepository.findAllById(
                        patients.stream().map(Patient::getUserId).toList()).stream()
                .collect(Collectors.toMap(User::getUserId, Function.identity()));
        Map<Integer, String> doctorNames = doctorRepository.findAllById(
                        patients.stream().map(Patient::getResponsibleDoctorId).filter(Objects::nonNull).distinct().toList())
                .stream()
                .collect(Collectors.toMap(Doctor::getDoctorId, d -> d.getUser().getFullName()));

        auditLogService.record(actor.userId(), "VIEW_ALERTS", "Alert", null, (Integer) null,
                "Viewed staff alert overview", actor.ipAddress());

        return byPatient.values().stream()
                .map(list -> toRow(list, users, doctorNames))
                // Patients with something still to handle first, then by the latest alert.
                .sorted(Comparator
                        .comparing((StaffAlertPatientResponse r) -> r.openCount() + r.acknowledgedCount() == 0)
                        .thenComparing(StaffAlertPatientResponse::latestAt,
                                Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    @Transactional(readOnly = true)
    public StaffAlertDetailResponse getPatientDetail(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);

        Contact doctor = patient.getResponsibleDoctorId() == null ? null
                : doctorRepository.findById(patient.getResponsibleDoctorId())
                        .map(d -> new Contact(d.getUser().getFullName(), d.getUser().getPhone()))
                        .orElse(null);

        List<FamilyContact> family = familyLinkRepository.findAcceptedByPatientIdOrderByIdAsc(patientId).stream()
                .map(link -> new FamilyContact(
                        link.getFamilyMember().getUser().getFullName(),
                        link.getFamilyMember().getUser().getPhone(),
                        link.getRelationship(),
                        link.isPrimaryContact()))
                // The primary contact is the first one to call.
                .sorted(Comparator.comparing((FamilyContact f) -> !f.primaryContact()))
                .toList();

        List<AlertItem> alerts = alertRepository.findAllForPatientNewestFirst(patientId).stream()
                .map(a -> new AlertItem(a.getId(), a.getAlertType(), a.getTitle(), a.getMessage(), a.getSeverity(),
                        a.getState(), a.getTriggeredAt(), a.getOccurrenceCount(), a.getResolutionNote()))
                .toList();

        auditLogService.record(actor.userId(), "VIEW_ALERTS", "Patient", patientId.longValue(),
                "Viewed staff alert detail", actor.ipAddress());

        return new StaffAlertDetailResponse(
                patient.getPatientId(),
                patient.getPatientCode(),
                patientUser == null ? null : patientUser.getFullName(),
                patientUser == null ? null : patientUser.getPhone(),
                patient.getEmergencyContact(),
                doctor,
                family,
                alerts);
    }

    private static StaffAlertPatientResponse toRow(List<Alert> list, Map<Integer, User> users,
            Map<Integer, String> doctorNames) {
        Alert latest = list.get(0);
        Patient patient = latest.getPatient();
        int open = 0;
        int acknowledged = 0;
        int resolved = 0;
        String highest = null;
        for (Alert alert : list) {
            String state = alert.getState();
            if (AlertCodes.STATE_RESOLVED.equals(state)) {
                resolved++;
                continue;
            }
            if (AlertCodes.STATE_OPEN.equals(state)) {
                open++;
            } else {
                acknowledged++;
            }
            if (AlertCodes.SEVERITY_CRITICAL.equals(alert.getSeverity())) {
                highest = AlertCodes.SEVERITY_CRITICAL;
            } else if (highest == null) {
                highest = alert.getSeverity();
            }
        }
        User user = users.get(patient.getUserId());
        return new StaffAlertPatientResponse(
                patient.getPatientId(),
                patient.getPatientCode(),
                user == null ? null : user.getFullName(),
                patient.getResponsibleDoctorId() == null ? null : doctorNames.get(patient.getResponsibleDoctorId()),
                open,
                acknowledged,
                resolved,
                highest,
                latest.getTitle(),
                latest.getTriggeredAt());
    }
}
