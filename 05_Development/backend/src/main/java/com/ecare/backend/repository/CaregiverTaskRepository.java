package com.ecare.backend.repository;

import com.ecare.backend.entity.CaregiverTask;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CaregiverTaskRepository extends JpaRepository<CaregiverTask, Integer> {

    @Query("""
            select ct from CaregiverTask ct
            where ct.assignedCaregiver.id in :caregiverIds
              and ct.status in :statuses
            order by ct.preferredStart asc
            """)
    List<CaregiverTask> findByAssignedCaregiverIdInAndStatusIn(
            @Param("caregiverIds") Collection<Integer> caregiverIds,
            @Param("statuses") Collection<String> statuses);

    @Query("""
            select ct from CaregiverTask ct
            join fetch ct.caregiverTaskType
            left join fetch ct.assignedCaregiver cg
            left join fetch cg.user
            where ct.patient.patientId = :patientId
            order by ct.preferredStart desc, ct.id desc
            """)
    List<CaregiverTask> findByPatientIdOrderByPreferredStartDesc(@Param("patientId") Integer patientId);
}
