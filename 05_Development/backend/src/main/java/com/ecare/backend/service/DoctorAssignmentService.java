package com.ecare.backend.service;

import com.ecare.backend.dto.patient.AssignDoctorRequest;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.PatientRepository;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Staff change the responsible doctor of patients (BR-01: exactly one responsible doctor at a time). */
@Service
@RequiredArgsConstructor
public class DoctorAssignmentService {

    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final AuditLogService auditLogService;

    /** Moves every patient or none: one wrong patient stops the whole change. Returns how many were moved. */
    @Transactional
    public int assign(Integer staffUserId, AssignDoctorRequest request, String ip) {
        Doctor doctor = doctorRepository.findById(request.newDoctorId())
                .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND, "Doctor not found"));
        if (doctor.getUser().getStatus() != UserStatus.Active) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "The new doctor account is locked");
        }
        List<Integer> ids = request.patientIds().stream().distinct().toList();
        List<Patient> patients = patientRepository.findAllById(ids);
        if (patients.size() != ids.size()) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Some patients were not found");
        }
        for (Patient patient : patients) {
            if (doctor.getDoctorId().equals(patient.getResponsibleDoctorId())) {
                throw new ApiException(ErrorCode.CONFLICT, "A patient already belongs to this doctor");
            }
        }
        for (Patient patient : patients) {
            Integer oldDoctorId = patient.getResponsibleDoctorId();
            patient.setResponsibleDoctorId(doctor.getDoctorId());
            String oldDoctor = oldDoctorId == null ? "none"
                    : doctorRepository.findDoctorFullName(oldDoctorId).orElse("?") + " (doctor #" + oldDoctorId + ")";
            auditLogService.record(staffUserId, AuditLogService.RESPONSIBLE_DOCTOR_CHANGE, "Patient",
                    patient.getPatientId().longValue(), patient.getPatientId(),
                    "Responsible doctor: " + oldDoctor + " -> " + doctor.getUser().getFullName()
                            + " (doctor #" + doctor.getDoctorId() + ")", ip);
        }
        return patients.size();
    }
}
