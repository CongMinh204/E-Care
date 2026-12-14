package com.ecare.backend.repository;

import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.dto.medicalrecord.AppointmentSummaryDto;
import com.ecare.backend.entity.Appointment;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppointmentRepository extends JpaRepository<Appointment, Integer> {
    @Query("""
            select a from Appointment a
            where a.patient.patientId = :patientId and a.doctor.doctorId = :doctorId
              and a.status = 'Booked' and a.scheduledStart >= :now
            order by a.scheduledStart, a.appointmentId
            limit 1
            """)
    Optional<Appointment> findNextBooking(Integer patientId, Integer doctorId, LocalDateTime now);

    @Query("""
            select a from Appointment a
            where a.patient.patientId = :patientId and a.status = 'Completed'
            order by a.scheduledStart desc, a.appointmentId desc
            limit 1
            """)
    Optional<Appointment> findLatestCompletedForPatient(@Param("patientId") Integer patientId);


    @Query("""
            select new com.ecare.backend.dto.medicalrecord.AppointmentSummaryDto(
                a.appointmentId, d.doctorId, u.fullName, a.scheduledStart, a.scheduledEnd,
                a.status, a.findings, a.conclusion, a.suggestedReexamDate, a.checkInTime)
            from Appointment a
            join a.doctor d
            join d.user u
            where a.patient.patientId = :patientId
            order by a.scheduledStart desc
            """)
    List<AppointmentSummaryDto> findRecentAppointments(@Param("patientId") Integer patientId);

    @Query("""
            select a from Appointment a join fetch a.patient p
            where p.responsibleDoctorId = :doctorId
              and (a.status = 'Completed'
                or (a.status = 'Booked' and a.doctor.doctorId = :doctorId and a.scheduledStart >= :todayStart))
            order by a.scheduledStart, a.appointmentId
            """)
    List<Appointment> findForDoctorPatientList(@Param("doctorId") Integer doctorId,
                                              @Param("todayStart") LocalDateTime todayStart);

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

    /**
     * Appointments that are not cancelled and start in [from, to), earliest first, with patient and doctor
     * names. {@code doctorId} null means every doctor.
     */
    @Query("""
            select new com.ecare.backend.dto.appointment.AppointmentRow(
                a.appointmentId, a.scheduledStart, a.scheduledEnd, a.status, a.checkInTime,
                p.patientId, p.patientCode, pu.fullName, pu.phone, d.doctorId, du.fullName)
            from Appointment a
            join a.patient p
            join User pu on pu.userId = p.userId
            join a.doctor d
            join d.user du
            where a.status <> 'Cancelled'
              and a.scheduledStart >= :from and a.scheduledStart < :to
              and (:doctorId is null or d.doctorId = :doctorId)
            order by a.scheduledStart asc, a.appointmentId asc
            """)
    List<AppointmentRow> findRows(@Param("from") LocalDateTime from,
                                  @Param("to") LocalDateTime to,
                                  @Param("doctorId") Integer doctorId);

    /** One appointment with its patient, doctor and the doctor's account loaded. */
    @Query("select a from Appointment a join fetch a.patient join fetch a.doctor d join fetch d.user "
            + "where a.appointmentId = :id")
    Optional<Appointment> findWithPeople(@Param("id") Integer appointmentId);

    /**
     * UC-65: saves the check-in time only if the appointment is still Booked and not checked in yet.
     * Returns 0 when another request was first or the appointment is not open, so a check-in happens once.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Appointment a set a.checkInTime = :time "
            + "where a.appointmentId = :id and a.status = 'Booked' and a.checkInTime is null")
    int markCheckedIn(@Param("id") Integer appointmentId, @Param("time") LocalDateTime time);
}
