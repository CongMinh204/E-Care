package com.ecare.backend.repository;

import com.ecare.backend.entity.MedicalRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface MedicalRecordRepository extends JpaRepository<MedicalRecord, Integer> {

    Optional<MedicalRecord> findByPatientPatientId(Integer patientId);
}
