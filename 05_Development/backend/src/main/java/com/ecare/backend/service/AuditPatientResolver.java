package com.ecare.backend.service;

import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.MedicalRecordRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import com.ecare.backend.repository.UserRepository;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Helps the audit log to find the patient behind an entry (BR-21) and to spot a doctor who is not responsible. */
@Component
@RequiredArgsConstructor
public class AuditPatientResolver {

    private final PatientRepository patientRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final AppointmentRepository appointmentRepository;
    private final UserRepository userRepository;
    private final DoctorRepository doctorRepository;

    /** The patient an existing record belongs to, or empty when the target is not patient data. */
    @Transactional(readOnly = true)
    public Optional<Integer> patientOf(String targetEntity, Long targetId) {
        if (targetEntity == null || targetId == null) {
            return Optional.empty();
        }
        int id = targetId.intValue();
        return switch (targetEntity) {
            case "Patient" -> Optional.of(id);
            case "MedicalRecord" -> medicalRecordRepository.findById(id).map(r -> r.getPatient().getPatientId());
            case "Prescription" -> prescriptionRepository.findById(id).map(r -> r.getPatient().getPatientId());
            case "Appointment" -> appointmentRepository.findById(id).map(r -> r.getPatient().getPatientId());
            default -> Optional.empty();
        };
    }

    /** True when the actor is a doctor and the patient's responsible doctor is somebody else. */
    @Transactional(readOnly = true)
    public boolean isDoctorNotResponsible(Integer actorUserId, Integer patientId) {
        if (actorUserId == null || patientId == null) {
            return false;
        }
        User actor = userRepository.findById(actorUserId).orElse(null);
        if (actor == null || actor.getRole() != UserRole.DOCTOR) {
            return false;
        }
        Integer myDoctorId = doctorRepository.findByUser_UserId(actorUserId).map(d -> d.getDoctorId()).orElse(null);
        Integer responsible = patientRepository.findById(patientId).map(Patient::getResponsibleDoctorId).orElse(null);
        return myDoctorId == null || !myDoctorId.equals(responsible);
    }
}
