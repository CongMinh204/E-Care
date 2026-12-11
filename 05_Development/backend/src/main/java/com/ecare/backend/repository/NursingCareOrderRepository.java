package com.ecare.backend.repository;

import com.ecare.backend.entity.NursingCareOrder;
import com.ecare.backend.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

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
}
