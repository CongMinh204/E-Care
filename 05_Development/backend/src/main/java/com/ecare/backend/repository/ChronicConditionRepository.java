package com.ecare.backend.repository;

import com.ecare.backend.entity.ChronicCondition;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ChronicConditionRepository extends JpaRepository<ChronicCondition, Integer> {

    List<ChronicCondition> findByMedicalRecordMedicalRecordId(Integer medicalRecordId);

    List<ChronicCondition> findByMedicalRecordMedicalRecordIdAndStatus(Integer medicalRecordId, String status);

    @Query("""
            select c from ChronicCondition c
            join fetch c.medicalRecord r join fetch r.patient p
            where p.responsibleDoctorId = :doctorId and c.status = 'Active'
            order by c.conditionName, c.conditionId
            """)
    List<ChronicCondition> findActiveForDoctor(@Param("doctorId") Integer doctorId);
}
