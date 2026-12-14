package com.ecare.backend.repository;

import com.ecare.backend.entity.CaregiverTask;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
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
            join fetch ct.patient
            left join fetch ct.assignedCaregiver cg
            left join fetch cg.user
            where ct.patient.patientId = :patientId
            order by ct.preferredStart desc, ct.id desc
            """)
    List<CaregiverTask> findByPatientIdOrderByPreferredStartDesc(@Param("patientId") Integer patientId);

    @Query("""
            select ct from CaregiverTask ct
            join fetch ct.caregiverTaskType
            join fetch ct.patient
            join fetch ct.requestedBy
            left join fetch ct.assignedCaregiver cg
            left join fetch cg.user
            where ct.id = :id
            """)
    Optional<CaregiverTask> findDetailedById(@Param("id") Integer id);

    @Query("""
            select ct from CaregiverTask ct
            join fetch ct.caregiverTaskType
            join fetch ct.patient
            left join fetch ct.assignedCaregiver cg
            left join fetch cg.user
            where ct.assignedCaregiver.id = :caregiverId
              and ct.status in :statuses
            order by ct.preferredStart asc, ct.id asc
            """)
    List<CaregiverTask> findByCaregiverAndStatusesOrderByStartAsc(
            @Param("caregiverId") Integer caregiverId,
            @Param("statuses") Collection<String> statuses);

    @Query("""
            select ct from CaregiverTask ct
            join fetch ct.caregiverTaskType
            join fetch ct.patient
            left join fetch ct.assignedCaregiver cg
            left join fetch cg.user
            where ct.assignedCaregiver.id = :caregiverId
              and ct.status = :status
            order by ct.checkOutTime desc, ct.id desc
            """)
    List<CaregiverTask> findByCaregiverAndStatusOrderByCheckOutDesc(
            @Param("caregiverId") Integer caregiverId,
            @Param("status") String status);

    @Query("""
            select ct from CaregiverTask ct
            join fetch ct.caregiverTaskType
            join fetch ct.patient
            left join fetch ct.assignedCaregiver cg
            left join fetch cg.user
            order by ct.preferredStart desc, ct.id desc
            """)
    List<CaregiverTask> findAllDetailedOrderByPreferredStartDesc();

    boolean existsByCaregiverTaskTypeId(Integer taskTypeId);

    @Query("""
            select ct from CaregiverTask ct
            join fetch ct.caregiverTaskType
            where ct.preferredStart >= :from and ct.preferredStart <= :to
            """)
    List<CaregiverTask> findByPreferredStartBetween(
            @Param("from") java.time.LocalDateTime from,
            @Param("to") java.time.LocalDateTime to);
}
