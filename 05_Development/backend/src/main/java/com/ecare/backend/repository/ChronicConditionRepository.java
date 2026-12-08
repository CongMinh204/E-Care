package com.ecare.backend.repository;

import com.ecare.backend.entity.ChronicCondition;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChronicConditionRepository extends JpaRepository<ChronicCondition, Integer> {

    List<ChronicCondition> findByMedicalRecordMedicalRecordId(Integer medicalRecordId);

    List<ChronicCondition> findByMedicalRecordMedicalRecordIdAndStatus(Integer medicalRecordId, String status);
}
