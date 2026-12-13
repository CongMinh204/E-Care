package com.ecare.backend.repository;

import com.ecare.backend.entity.NursingCareOrder;
import com.ecare.backend.entity.User;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NursingCareOrderRepository extends JpaRepository<NursingCareOrder, Integer> {

    /**
     * Checks BR-04: whether the nurse is currently checked in (and not yet checked out)
     * on a care order for the given patient.
     */
    @Query("""
            select count(o) > 0
            from NursingCareOrder o
            join o.assignedNurse n
            where n.user.userId = :nurseUserId
              and o.patient.patientId = :patientId
              and o.checkInTime is not null
              and o.checkOutTime is null
            """)
    boolean hasActiveCheckedInOrder(@Param("nurseUserId") Integer nurseUserId,
                                    @Param("patientId") Integer patientId);

    @Query("""
            select count(o) > 0
            from NursingCareOrder o
            join o.assignedNurse n
            where n.user.userId = :nurseUserId
              and o.patient.patientId = :patientId
              and o.status = 'Open'
            """)
    boolean hasOpenAssignedOrder(@Param("nurseUserId") Integer nurseUserId,
                                 @Param("patientId") Integer patientId);

    @Query("""
            select distinct n.user
            from NursingCareOrder o
            join o.assignedNurse n
            where o.patient.patientId = :patientId
              and o.checkInTime is not null
              and o.checkOutTime is null
            """)
    List<User> findCheckedInNurseUsers(@Param("patientId") Integer patientId);

    @Query("""
            select o from NursingCareOrder o
            where o.assignedNurse.id in :nurseIds
              and o.status = :status
            order by o.scheduledStart asc
            """)
    List<NursingCareOrder> findByAssignedNurseIdInAndStatus(
            @Param("nurseIds") Collection<Integer> nurseIds,
            @Param("status") String status);

    @Query("""
            select o from NursingCareOrder o
            join fetch o.patient
            join fetch o.doctor d
            join fetch d.user
            left join fetch o.assignedNurse n
            left join fetch n.user
            where o.doctor.doctorId = :doctorId
            order by o.scheduledStart desc, o.id desc
            """)
    List<NursingCareOrder> findByDoctorIdOrderByScheduledStartDesc(@Param("doctorId") Integer doctorId);

    @Query("""
            select o from NursingCareOrder o
            join fetch o.patient
            join fetch o.doctor d
            join fetch d.user
            left join fetch o.assignedNurse n
            left join fetch n.user
            where o.assignedNurse.id = :nurseId
              and o.status = :status
            order by o.scheduledStart asc, o.id asc
            """)
    List<NursingCareOrder> findByNurseIdAndStatusOrderByStartAsc(
            @Param("nurseId") Integer nurseId,
            @Param("status") String status);

    @Query("""
            select o from NursingCareOrder o
            join fetch o.patient
            join fetch o.doctor d
            join fetch d.user
            left join fetch o.assignedNurse n
            left join fetch n.user
            where o.assignedNurse.id = :nurseId
              and o.status = :status
            order by o.checkOutTime desc, o.id desc
            """)
    List<NursingCareOrder> findByNurseIdAndStatusOrderByCheckOutDesc(
            @Param("nurseId") Integer nurseId,
            @Param("status") String status);

    @Query("""
            select o from NursingCareOrder o
            join fetch o.patient
            join fetch o.doctor d
            join fetch d.user
            left join fetch o.assignedNurse n
            left join fetch n.user
            where o.id = :id
            """)
    Optional<NursingCareOrder> findDetailedById(@Param("id") Integer id);

    long countByScheduledStartBetween(LocalDateTime from, LocalDateTime to);
}
