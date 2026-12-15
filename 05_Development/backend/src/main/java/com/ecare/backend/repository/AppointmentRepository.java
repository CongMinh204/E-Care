package com.ecare.backend.repository;

import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.dto.medicalrecord.AppointmentSummaryDto;
import com.ecare.backend.entity.Appointment;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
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
                a.status,
                case when a.status = 'Completed' then a.findings else null end,
                case when a.status = 'Completed' then a.conclusion else null end,
                a.suggestedReexamDate, a.checkInTime)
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

    /** The doctor has seen the patient: a visit with this doctor that was checked in (waiting, in exam or done). */
    @Query("select count(a) > 0 from Appointment a where a.doctor.doctorId = :doctorId "
            + "and a.patient.patientId = :patientId and a.checkInTime is not null "
            + "and a.status in ('Booked', 'Completed')")
    boolean doctorHasVisitWith(@Param("doctorId") Integer doctorId, @Param("patientId") Integer patientId);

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

    /** Appointments of the patient that are not cancelled and start in [from, to) (the one-per-day rule). */
    @Query("select count(a) from Appointment a where a.patient.patientId = :patientId "
            + "and a.status <> 'Cancelled' and a.scheduledStart >= :from and a.scheduledStart < :to")
    long countPatientActiveBetween(@Param("patientId") Integer patientId,
                                   @Param("from") LocalDateTime from,
                                   @Param("to") LocalDateTime to);

    /** Number of Booked appointments of the patient that start after {@code now} (the upcoming limit). */
    @Query("select count(a) from Appointment a where a.patient.patientId = :patientId "
            + "and a.status = 'Booked' and a.scheduledStart > :now")
    long countPatientUpcoming(@Param("patientId") Integer patientId, @Param("now") LocalDateTime now);

    /** Start times of the patient's appointments that are not cancelled and start at or after {@code from}. */
    @Query("select a.scheduledStart from Appointment a where a.patient.patientId = :patientId "
            + "and a.status <> 'Cancelled' and a.scheduledStart >= :from order by a.scheduledStart")
    List<LocalDateTime> findActiveStartsFrom(@Param("patientId") Integer patientId,
                                             @Param("from") LocalDateTime from);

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
                p.patientId, p.patientCode, pu.fullName, pu.phone, d.doctorId, du.fullName, a.reason,
                a.queueNumber, a.examStartedAt, p.responsibleDoctorId, rdu.fullName)
            from Appointment a
            join a.patient p
            join User pu on pu.userId = p.userId
            join a.doctor d
            join d.user du
            left join Doctor rd on rd.doctorId = p.responsibleDoctorId
            left join rd.user rdu
            where a.status <> 'Cancelled'
              and a.scheduledStart >= :from and a.scheduledStart < :to
              and (:doctorId is null or d.doctorId = :doctorId)
            order by a.scheduledStart asc, a.appointmentId asc
            """)
    List<AppointmentRow> findRows(@Param("from") LocalDateTime from,
                                  @Param("to") LocalDateTime to,
                                  @Param("doctorId") Integer doctorId);

    /**
     * One page of the appointments of findRows, searched by patient name (accents and case ignored),
     * patient code or phone number. {@code pattern} is a LIKE pattern from ListSearch, null for no search.
     * {@code stage} keeps one step of the visit (see {@link VisitStage}), null for every step.
     * The order comes from the Pageable.
     */
    @Query(value = """
            select new com.ecare.backend.dto.appointment.AppointmentRow(
                a.appointmentId, a.scheduledStart, a.scheduledEnd, a.status, a.checkInTime,
                p.patientId, p.patientCode, pu.fullName, pu.phone, d.doctorId, du.fullName, a.reason,
                a.queueNumber, a.examStartedAt, p.responsibleDoctorId, rdu.fullName)
            from Appointment a
            join a.patient p
            join User pu on pu.userId = p.userId
            join a.doctor d
            join d.user du
            left join Doctor rd on rd.doctorId = p.responsibleDoctorId
            left join rd.user rdu
            where a.status <> 'Cancelled'
              and a.scheduledStart >= :from and a.scheduledStart < :to
              and (:doctorId is null or d.doctorId = :doctorId)
              and (:pattern is null
                   or replace(collate(pu.fullName as Latin1_General_CI_AI), 'đ', 'd') like :pattern escape '\\'
                   or p.patientCode like :pattern escape '\\'
                   or pu.phone like :pattern escape '\\')
            """ + STAGE_FILTER, countQuery = """
            select count(a)
            from Appointment a
            join a.patient p
            join User pu on pu.userId = p.userId
            join a.doctor d
            where a.status <> 'Cancelled'
              and a.scheduledStart >= :from and a.scheduledStart < :to
              and (:doctorId is null or d.doctorId = :doctorId)
              and (:pattern is null
                   or replace(collate(pu.fullName as Latin1_General_CI_AI), 'đ', 'd') like :pattern escape '\\'
                   or p.patientCode like :pattern escape '\\'
                   or pu.phone like :pattern escape '\\')
            """ + STAGE_FILTER)
    Page<AppointmentRow> searchRows(@Param("from") LocalDateTime from,
                                    @Param("to") LocalDateTime to,
                                    @Param("doctorId") Integer doctorId,
                                    @Param("pattern") String pattern,
                                    @Param("stage") String stage,
                                    Pageable pageable);

    /** Steps of a visit used by the check-in tabs; the names are sent as {@code stage}. */
    enum VisitStage { NOT_ARRIVED, WAITING, IN_EXAM, COMPLETED, NO_SHOW }

    String STAGE_FILTER = """
            and (:stage is null
                 or (:stage = 'NOT_ARRIVED' and a.status = 'Booked' and a.checkInTime is null)
                 or (:stage = 'WAITING' and a.status = 'Booked' and a.checkInTime is not null
                     and a.examStartedAt is null)
                 or (:stage = 'IN_EXAM' and a.status = 'Booked' and a.examStartedAt is not null)
                 or (:stage = 'COMPLETED' and a.status = 'Completed')
                 or (:stage = 'NO_SHOW' and a.status = 'NoShow'))
            """;

    /** Highest queue number given to the doctor's appointments that start in [from, to); 0 when none. */
    @Query("select coalesce(max(a.queueNumber), 0) from Appointment a where a.doctor.doctorId = :doctorId "
            + "and a.scheduledStart >= :from and a.scheduledStart < :to")
    int maxQueueNumber(@Param("doctorId") Integer doctorId,
                       @Param("from") LocalDateTime from,
                       @Param("to") LocalDateTime to);

    /**
     * The doctor's checked-in patients of [from, to) who wait to be called in (Booked, not in exam),
     * in queue order.
     */
    @Query("select a from Appointment a where a.doctor.doctorId = :doctorId "
            + "and a.scheduledStart >= :from and a.scheduledStart < :to "
            + "and a.status = 'Booked' and a.checkInTime is not null and a.examStartedAt is null "
            + "order by a.queueNumber asc, a.appointmentId asc")
    List<Appointment> findWaiting(@Param("doctorId") Integer doctorId,
                                  @Param("from") LocalDateTime from,
                                  @Param("to") LocalDateTime to);

    /**
     * Moves every queue number from {@code number} up by one in the doctor's queue of [from, to), to make room
     * for a patient placed at {@code number}.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Appointment a set a.queueNumber = a.queueNumber + 1 where a.doctor.doctorId = :doctorId "
            + "and a.scheduledStart >= :from and a.scheduledStart < :to and a.queueNumber >= :number")
    int shiftQueueFrom(@Param("doctorId") Integer doctorId,
                       @Param("from") LocalDateTime from,
                       @Param("to") LocalDateTime to,
                       @Param("number") Integer number);

    /** Completed visits whose suggested re-examination date is in [from, to], with patient and doctor loaded. */
    @Query("select a from Appointment a join fetch a.patient join fetch a.doctor d join fetch d.user "
            + "where a.status = 'Completed' and a.suggestedReexamDate between :from and :to")
    List<Appointment> findReexamsDue(@Param("from") LocalDate from, @Param("to") LocalDate to);

    /**
     * Whether the patient has a booked or completed appointment starting after {@code after}: then the
     * re-examination of a visit at {@code after} is booked or done, and no reminder is needed.
     */
    @Query("select count(a) > 0 from Appointment a where a.patient.patientId = :patientId "
            + "and a.scheduledStart > :after and a.status in ('Booked', 'Completed')")
    boolean hasVisitAfter(@Param("patientId") Integer patientId, @Param("after") LocalDateTime after);

    /** One appointment with its patient, doctor and the doctor's account loaded. */
    @Query("select a from Appointment a join fetch a.patient join fetch a.doctor d join fetch d.user "
            + "where a.appointmentId = :id")
    Optional<Appointment> findWithPeople(@Param("id") Integer appointmentId);

    /**
     * UC-65: saves the check-in time only if the appointment is still Booked and not checked in yet.
     * Returns 0 when another request was first or the appointment is not open, so a check-in happens once.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Appointment a set a.checkInTime = :time, a.queueNumber = :queue "
            + "where a.appointmentId = :id and a.status = 'Booked' and a.checkInTime is null")
    int markCheckedIn(@Param("id") Integer appointmentId, @Param("time") LocalDateTime time,
                      @Param("queue") Integer queueNumber);

    /**
     * Marks a booked appointment as NoShow, only if it is not in exam (not checked in, or checked in and left).
     * Returns 0 when a call-in, cancel or another mark was first.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Appointment a set a.status = 'NoShow' "
            + "where a.appointmentId = :id and a.status = 'Booked' and a.examStartedAt is null")
    int markNoShow(@Param("id") Integer appointmentId);

    /**
     * Cancels the appointment only if it is still Booked and not checked in.
     * Returns 0 when a check-in or another cancel was first.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Appointment a set a.status = 'Cancelled' "
            + "where a.appointmentId = :id and a.status = 'Booked' and a.checkInTime is null")
    int markCancelled(@Param("id") Integer appointmentId);

    @Query("select a from Appointment a join fetch a.doctor d join fetch d.user "
            + "where a.scheduledStart >= :from and a.scheduledStart <= :to")
    List<Appointment> findByScheduledStartBetweenWithDoctor(
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to);

    /** Visits starting in [from, to) per doctor and status: rows of {doctorId, status, visits, distinct patients}. */
    @Query("select a.doctor.doctorId, a.status, count(a), count(distinct a.patient.patientId) "
            + "from Appointment a where a.scheduledStart >= :from and a.scheduledStart < :to "
            + "group by a.doctor.doctorId, a.status")
    List<Object[]> countByDoctorAndStatus(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** Patients with a completed visit starting in [from, to), each counted once. */
    @Query("select count(distinct a.patient.patientId) from Appointment a "
            + "where a.status = 'Completed' and a.scheduledStart >= :from and a.scheduledStart < :to")
    long countExaminedPatients(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** Latest completed visit per patient: rows of {patientId, start}. */
    @Query("select a.patient.patientId, max(a.scheduledStart) from Appointment a "
            + "where a.status = 'Completed' and a.patient.patientId in :patientIds group by a.patient.patientId")
    List<Object[]> findLastCompletedStarts(@Param("patientIds") List<Integer> patientIds);

    /** Next booked visit after {@code now} per patient: rows of {patientId, start}. */
    @Query("select a.patient.patientId, min(a.scheduledStart) from Appointment a "
            + "where a.status = 'Booked' and a.scheduledStart > :now and a.patient.patientId in :patientIds "
            + "group by a.patient.patientId")
    List<Object[]> findNextBookedStarts(@Param("patientIds") List<Integer> patientIds,
                                        @Param("now") LocalDateTime now);
}
