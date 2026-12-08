package com.ecare.backend.repository;

import com.ecare.backend.dto.medicalrecord.AppointmentSummaryDto;
import com.ecare.backend.entity.Appointment;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppointmentRepository extends JpaRepository<Appointment, Integer> {

    @Query("""
            select new com.ecare.backend.dto.medicalrecord.AppointmentSummaryDto(
                a.appointmentId, d.doctorId, u.fullName, a.scheduledStart, a.scheduledEnd,
                a.status, a.findings, a.conclusion, a.suggestedReexamDate)
            from Appointment a
            join a.doctor d
            join d.user u
            where a.patient.patientId = :patientId
            order by a.scheduledStart desc
            """)
    List<AppointmentSummaryDto> findRecentAppointments(@Param("patientId") Integer patientId);

    /** Appointments of a doctor (by the doctor's user id) that are not cancelled and overlap [from, to). */
    @Query("select a from Appointment a where a.doctor.user.userId = :doctorUserId and a.status <> 'Cancelled' "
            + "and a.scheduledStart < :to and a.scheduledEnd > :from")
    List<Appointment> findNotCancelledOverlapping(@Param("doctorUserId") Integer doctorUserId,
                                                  @Param("from") LocalDateTime from,
                                                  @Param("to") LocalDateTime to);

    /** Appointments of a doctor (by doctor id) that are not cancelled and overlap [from, to). */
    @Query("select a from Appointment a where a.doctor.doctorId = :doctorId and a.status <> 'Cancelled' "
            + "and a.scheduledStart < :to and a.scheduledEnd > :from")
    List<Appointment> findDoctorAppointmentsOverlapping(@Param("doctorId") Integer doctorId,
                                                        @Param("from") LocalDateTime from,
                                                        @Param("to") LocalDateTime to);

    /** True when the patient already has an appointment (not cancelled) that overlaps [from, to). */
    @Query("select count(a) > 0 from Appointment a where a.patient.patientId = :patientId "
            + "and a.status <> 'Cancelled' and a.scheduledStart < :to and a.scheduledEnd > :from")
    boolean patientHasOverlapping(@Param("patientId") Integer patientId,
                                  @Param("from") LocalDateTime from,
                                  @Param("to") LocalDateTime to);

    /** Every appointment of a patient, newest first, with the doctor and the doctor's account loaded. */
    @Query("select a from Appointment a join fetch a.doctor d join fetch d.user "
            + "where a.patient.patientId = :patientId order by a.scheduledStart desc")
    List<Appointment> findAllOfPatient(@Param("patientId") Integer patientId);
}
