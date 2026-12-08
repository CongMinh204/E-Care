package com.ecare.backend.service;

import com.ecare.backend.entity.Patient;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Centralized authorization checks for patient and medical data (BR-01, BR-02).
 */
@Service
@RequiredArgsConstructor
public class PatientAccessService {

    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final FamilyLinkRepository familyLinkRepository;

    public Patient findPatientOrThrow(Integer patientId) {
        return patientRepository.findById(patientId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient not found"));
    }

    public void requireCanViewPatient(CurrentActor actor, Patient patient) {
        if (actor.isStaff()) {
            return;
        }
        if (actor.isElderly() && actor.userId().equals(patient.getUserId())) {
            return;
        }
        if (actor.isDoctor()) {
            Integer doctorId = doctorRepository.findDoctorIdByUserId(actor.userId())
                    .orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN));
            if (doctorId.equals(patient.getResponsibleDoctorId())) {
                return;
            }
            throw new ApiException(ErrorCode.FORBIDDEN, "Doctor is not assigned to this patient");
        }
        if (actor.isFamilyMember()) {
            if (familyLinkRepository.hasAcceptedFamilyLink(actor.userId(), patient.getPatientId())) {
                return;
            }
            throw new ApiException(ErrorCode.FORBIDDEN, "No accepted family link with this patient");
        }
        throw new ApiException(ErrorCode.FORBIDDEN);
    }

    public Integer requireResponsibleDoctor(CurrentActor actor, Patient patient) {
        if (!actor.isDoctor()) {
            throw new ApiException(ErrorCode.FORBIDDEN, "Only the responsible doctor can perform this action");
        }
        Integer doctorId = doctorRepository.findDoctorIdByUserId(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN, "Doctor profile not found"));
        if (!doctorId.equals(patient.getResponsibleDoctorId())) {
            throw new ApiException(ErrorCode.FORBIDDEN, "Doctor is not the responsible doctor for this patient");
        }
        return doctorId;
    }

    public Integer requireDoctorId(CurrentActor actor) {
        if (!actor.isDoctor()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return doctorRepository.findDoctorIdByUserId(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN, "Doctor profile not found"));
    }
}
