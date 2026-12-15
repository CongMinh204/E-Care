package com.ecare.backend.service;

import com.ecare.backend.dto.patient.PatientProfileResponse;
import com.ecare.backend.dto.patient.PatientSummaryResponse;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class PatientService {

    private final PatientRepository patientRepository;
    private final PatientAccessService patientAccessService;
    private final UserRepository userRepository;
    private final DoctorRepository doctorRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public List<PatientSummaryResponse> listPatients(CurrentActor actor, String search, String status) {
        List<Patient> patients;
        if (actor.isStaff()) {
            patients = patientRepository.findAll();
        } else if (actor.isDoctor()) {
            Integer doctorId = patientAccessService.requireDoctorId(actor);
            patients = patientRepository.findByResponsibleDoctorId(doctorId);
        } else {
            throw new ApiException(ErrorCode.FORBIDDEN, "Only Doctor or Staff can view patient list");
        }

        List<Integer> userIds = patients.stream().map(patient -> patient.getUserId()).distinct().toList();
        Map<Integer, User> usersById = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(user -> user.getUserId(), user -> user));

        String normalizedSearch = search == null ? null : search.trim().toLowerCase(Locale.ROOT);
        String normalizedStatus = status == null || status.isBlank() ? null : status.trim();

        return patients.stream()
                .filter(p -> normalizedStatus == null || normalizedStatus.equalsIgnoreCase(p.getStatus()))
                .map(p -> toSummary(p, usersById.get(p.getUserId())))
                .filter(dto -> matchesSearch(dto, normalizedSearch))
                .toList();
    }

    @Transactional(readOnly = true)
    public PatientProfileResponse getPatientProfile(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireCanViewPatientProfile(actor, patient);

        User userInfo = userRepository.findById(patient.getUserId()).orElse(null);
        String doctorName = patient.getResponsibleDoctorId() == null
                ? null
                : doctorRepository.findDoctorFullName(patient.getResponsibleDoctorId()).orElse(null);
        int linkedFamilyCount = (int) familyLinkRepository.countAcceptedFamilyMembers(patient.getPatientId());

        auditLogService.record(
                actor.userId(),
                "VIEW_PATIENT_PROFILE",
                "Patient",
                patient.getPatientId().longValue(),
                "Viewed patient profile",
                actor.ipAddress()
        );

        return new PatientProfileResponse(
                patient.getPatientId(),
                patient.getUserId(),
                patient.getPatientCode(),
                userInfo == null ? null : userInfo.getFullName(),
                userInfo == null ? null : userInfo.getPhone(),
                userInfo == null ? null : userInfo.getEmail(),
                userInfo == null ? null : userInfo.getCccd(),
                patient.getDateOfBirth(),
                patient.getGender(),
                patient.getAddress(),
                patient.getEmergencyContact(),
                patient.getHealthBackground(),
                patient.getResponsibleDoctorId(),
                doctorName,
                patient.getStatus(),
                linkedFamilyCount
        );
    }

    private PatientSummaryResponse toSummary(Patient patient, User userInfo) {
        return new PatientSummaryResponse(
                patient.getPatientId(),
                patient.getPatientCode(),
                userInfo == null ? null : userInfo.getFullName(),
                userInfo == null ? null : userInfo.getPhone(),
                patient.getDateOfBirth(),
                patient.getGender(),
                patient.getResponsibleDoctorId(),
                patient.getStatus()
        );
    }

    private boolean matchesSearch(PatientSummaryResponse dto, String search) {
        if (search == null || search.isEmpty()) {
            return true;
        }
        return containsIgnoreCase(dto.patientCode(), search)
                || containsIgnoreCase(dto.fullName(), search)
                || containsIgnoreCase(dto.phone(), search);
    }

    private boolean containsIgnoreCase(String value, String needleLower) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(needleLower);
    }
}
