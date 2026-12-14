package com.ecare.backend.service;

import com.ecare.backend.entity.Patient;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Centralized whitelist authorization checks aligned with SRS 1.3.2 & 1.4.2 (BR-01, BR-02).
 */
@Service
@RequiredArgsConstructor
public class PatientAccessService {

    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final AppointmentRepository appointmentRepository;

    public Patient findPatientOrThrow(Integer patientId) {
        return patientRepository.findById(patientId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient not found"));
    }

    /** Backward-compatible alias used by other modules (e.g. SymptomReportService, WatchService). */
    public void requireCanViewPatient(CurrentActor actor, Patient patient) {
        requireCanViewPatientProfile(actor, patient);
    }

    /** UC-13 View Patient Profile: Staff, responsible Doctor (BR-01), Accepted Family Member (BR-02), or Elderly (self). */
    public void requireCanViewPatientProfile(CurrentActor actor, Patient patient) {
        if (actor.isStaff()) {
            return;
        }
        if (actor.isElderly() && actor.userId().equals(patient.getUserId())) {
            return;
        }
        if (isResponsibleDoctorOrAcceptedFamily(actor, patient)) {
            return;
        }
        throw new ApiException(ErrorCode.FORBIDDEN,
                "Only Staff, the patient, the responsible doctor, or an accepted family member can view patient profile");
    }

    /** UC-14 View Medical Record: responsible Doctor (BR-01) or Accepted Family Member (BR-02) only. */
    public void requireCanViewMedicalRecord(CurrentActor actor, Patient patient) {
        // The doctor examining the patient (a checked-in visit with this doctor) reads the record too: a patient
        // may book a doctor who is not the responsible one. Only the responsible doctor changes it (UC-15).
        if (actor.isDoctor()) {
            Integer doctorId = requireDoctorId(actor);
            if (doctorId.equals(patient.getResponsibleDoctorId())
                    || appointmentRepository.doctorHasVisitWith(doctorId, patient.getPatientId())) {
                return;
            }
        }
        if (isResponsibleDoctorOrAcceptedFamily(actor, patient)) {
            return;
        }
        throw new ApiException(ErrorCode.FORBIDDEN,
                "Only the responsible doctor, the examining doctor or an accepted family member can view medical records");
    }

    /** Screen #13 / UC-22 Prescriptions & Adherence: responsible Doctor, Accepted Family Member, or Elderly (self). */
    public void requireCanViewPrescriptionsAndAdherence(CurrentActor actor, Patient patient) {
        if (actor.isElderly() && actor.userId().equals(patient.getUserId())) {
            return;
        }
        if (isResponsibleDoctorOrAcceptedFamily(actor, patient)) {
            return;
        }
        throw new ApiException(ErrorCode.FORBIDDEN,
                "Only the patient, an accepted family member, or the responsible doctor can view prescriptions and adherence");
    }

    /** BR-01: responsible Doctor only (UC-15, UC-16, UC-18, UC-19). */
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

    /**
     * UC-18/UC-19 prescribing: the responsible doctor (BR-01), or the doctor who examines the patient in this
     * appointment (a patient may book another doctor, e.g. of another specialty). Returns the doctor id.
     */
    public Integer requirePrescriber(CurrentActor actor, Patient patient, Integer examiningDoctorId) {
        Integer doctorId = requireDoctorId(actor);
        if (doctorId.equals(patient.getResponsibleDoctorId()) || doctorId.equals(examiningDoctorId)) {
            return doctorId;
        }
        throw new ApiException(ErrorCode.FORBIDDEN,
                "Only the responsible doctor or the doctor of the appointment can prescribe");
    }

    public Integer requireDoctorId(CurrentActor actor) {
        if (!actor.isDoctor()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return doctorRepository.findDoctorIdByUserId(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN, "Doctor profile not found"));
    }

    public boolean isAcceptedFamilyMember(CurrentActor actor, Patient patient) {
        return actor.isFamilyMember()
                && familyLinkRepository.hasAcceptedFamilyLink(actor.userId(), patient.getPatientId());
    }

    private boolean isResponsibleDoctorOrAcceptedFamily(CurrentActor actor, Patient patient) {
        if (actor.isDoctor()) {
            Integer doctorId = doctorRepository.findDoctorIdByUserId(actor.userId())
                    .orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN));
            if (doctorId.equals(patient.getResponsibleDoctorId())) {
                return true;
            }
            throw new ApiException(ErrorCode.FORBIDDEN, "Doctor is not assigned to this patient");
        }
        if (actor.isFamilyMember()) {
            if (familyLinkRepository.hasAcceptedFamilyLink(actor.userId(), patient.getPatientId())) {
                return true;
            }
            throw new ApiException(ErrorCode.FORBIDDEN, "No accepted family link with this patient");
        }
        return false;
    }
}
