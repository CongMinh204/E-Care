package com.ecare.backend.repository;

import com.ecare.backend.entity.Appointment;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppointmentRepository extends JpaRepository<Appointment, Integer> {

    /** Appointments of a doctor (by the doctor's user id) that are not cancelled and overlap [from, to). */
    @Query("select a from Appointment a where a.doctor.user.userId = :doctorUserId and a.status <> 'Cancelled' "
            + "and a.scheduledStart < :to and a.scheduledEnd > :from")
    List<Appointment> findNotCancelledOverlapping(@Param("doctorUserId") Integer doctorUserId,
                                                  @Param("from") LocalDateTime from,
                                                  @Param("to") LocalDateTime to);
}
