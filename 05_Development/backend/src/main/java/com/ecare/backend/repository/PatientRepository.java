package com.ecare.backend.repository;

import com.ecare.backend.entity.Patient;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PatientRepository extends JpaRepository<Patient, Integer> {

    Optional<Patient> findByUserId(Integer userId);

    Optional<Patient> findByPatientCode(String patientCode);

    List<Patient> findByResponsibleDoctorId(Integer responsibleDoctorId);

    List<Patient> findByStatus(String status);
}
