package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.dto.appointment.CheckInListResponse;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.AppointmentRepository.VisitStage;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-65 Check In Patient (ST_CheckIn). The staff member checks the patient's identity at the desk, then checks in
 * today's booked appointment at any time of that day: the system saves {@code check_in_time}, places the patient in
 * the doctor's queue (see {@link #queueTime}) and notifies the doctor. The web warns the staff member when the
 * patient is much earlier or later than the appointment, but does not refuse. The status stays Booked ("checked in" is not a status). If the identity is not valid the
 * staff member does not check in. A patient who does not come can be marked NoShow.
 */
@Service
@RequiredArgsConstructor
public class CheckInService {

    static final String CHECK_IN_PATIENT = "CHECK_IN_PATIENT";
    static final String MARK_NO_SHOW = "MARK_NO_SHOW";
    /** A patient who has not arrived this long after the start can be marked as not coming. */
    static final Duration NO_SHOW_AFTER = Duration.ofMinutes(30);
    static final String NOTIFICATION_TYPE = "APPOINTMENT_CHECK_IN";
    static final String TARGET = "Appointment";
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final AuditLogService auditLogService;

    /**
     * Appointments (not cancelled) of one day, today when empty, optionally of one doctor and one step of the
     * visit ({@code stage}, null for all). The waiting tab is in queue order, the others by time.
     */
    @Transactional(readOnly = true)
    public CheckInListResponse list(LocalDate date, Integer doctorId, VisitStage stage, String query,
                                    Integer page, Integer size) {
        LocalDate day = date != null ? date : today();
        LocalDateTime from = day.atStartOfDay();
        LocalDateTime to = day.plusDays(1).atStartOfDay();
        // The counters count the whole day of the chosen doctor (one day is a short list); the table is searched.
        List<AppointmentRow> rows = appointmentRepository.findRows(from, to, doctorId);
        Sort order = stage == VisitStage.WAITING
                ? Sort.by("queueNumber", "appointmentId")
                : Sort.by("scheduledStart", "appointmentId");
        Page<AppointmentRow> found = appointmentRepository.searchRows(from, to, doctorId,
                ListSearch.likePattern(query), stage == null ? null : stage.name(),
                ListSearch.page(page, size, order));
        return new CheckInListResponse(day, rows.size(),
                count(rows, VisitStage.NOT_ARRIVED), count(rows, VisitStage.WAITING), count(rows, VisitStage.IN_EXAM),
                count(rows, VisitStage.COMPLETED), count(rows, VisitStage.NO_SHOW),
                found.getContent(), found.getNumber(), found.getSize(), found.getTotalElements(),
                found.getTotalPages());
    }

    /** The step of the visit an appointment is at (the same rules as the stage filter of the repository). */
    static VisitStage stageOf(AppointmentRow row) {
        return switch (row.status()) {
            case "Completed" -> VisitStage.COMPLETED;
            case "NoShow" -> VisitStage.NO_SHOW;
            default -> row.checkInTime() == null ? VisitStage.NOT_ARRIVED
                    : row.examStartedAt() == null ? VisitStage.WAITING : VisitStage.IN_EXAM;
        };
    }

    private static long count(List<AppointmentRow> rows, VisitStage stage) {
        return rows.stream().filter(r -> stageOf(r) == stage).count();
    }

    @Transactional
    public AppointmentRow checkIn(AuthenticatedUser staff, Integer appointmentId, String ip) {
        Appointment appointment = appointmentRepository.findWithPeople(appointmentId)
                .orElseThrow(() -> new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND));
        if (!AppointmentService.BOOKED.equals(appointment.getStatus())) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_OPEN);
        }
        if (appointment.getCheckInTime() != null) {
            throw new ApiException(ErrorCode.ALREADY_CHECKED_IN);
        }
        if (!appointment.getScheduledStart().toLocalDate().equals(today())) {
            throw new ApiException(ErrorCode.CHECK_IN_NOT_TODAY);
        }
        // DATETIME2(0) keeps whole seconds.
        LocalDateTime now = LocalDateTime.now(AppointmentService.CLINIC_ZONE).truncatedTo(ChronoUnit.SECONDS);

        // The place in the doctor's queue of the day. The doctor row is locked so that two check-ins
        // for the same doctor do not get the same number.
        Integer doctorId = appointment.getDoctor().getDoctorId();
        doctorRepository.lockById(doctorId);
        LocalDate day = appointment.getScheduledStart().toLocalDate();
        LocalDateTime dayStart = day.atStartOfDay();
        LocalDateTime dayEnd = day.plusDays(1).atStartOfDay();
        Integer before = firstLaterInQueue(appointmentRepository.findWaiting(doctorId, dayStart, dayEnd),
                queueTime(now, appointment.getScheduledStart()));
        int queueNumber;
        if (before != null) {
            appointmentRepository.shiftQueueFrom(doctorId, dayStart, dayEnd, before);
            queueNumber = before;
        } else {
            queueNumber = appointmentRepository.maxQueueNumber(doctorId, dayStart, dayEnd) + 1;
        }
        if (appointmentRepository.markCheckedIn(appointmentId, now, queueNumber) == 0) {
            // Another staff member checked in the same appointment a moment earlier.
            throw new ApiException(ErrorCode.ALREADY_CHECKED_IN);
        }

        Patient patient = appointment.getPatient();
        User patientUser = userRepository.findById(patient.getUserId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient account not found"));
        User doctorUser = appointment.getDoctor().getUser();
        notifyDoctor(doctorUser, appointment, patient, patientUser);
        auditLogService.record(staff.userId(), CHECK_IN_PATIENT, TARGET, appointmentId.longValue(), null, ip);

        return new AppointmentRow(appointmentId, appointment.getScheduledStart(), appointment.getScheduledEnd(),
                appointment.getStatus(), now, patient.getPatientId(), patient.getPatientCode(),
                patientUser.getFullName(), patientUser.getPhone(), appointment.getDoctor().getDoctorId(),
                doctorUser.getFullName(), appointment.getReason(), queueNumber, null,
                patient.getResponsibleDoctorId(), responsibleDoctorName(patient));
    }

    /** Name of the patient's responsible doctor, or null when none is assigned. */
    private String responsibleDoctorName(Patient patient) {
        return patient.getResponsibleDoctorId() == null ? null
                : doctorRepository.findDoctorFullName(patient.getResponsibleDoctorId()).orElse(null);
    }

    /**
     * The time a checked-in patient is placed in the queue by: the later of the arrival and the appointment start.
     * A patient who is on time or late waits by arrival; a patient who comes early waits for the appointment time,
     * so an early arrival does not go before a patient whose appointment is earlier. Equal times keep arrival order.
     */
    static LocalDateTime queueTime(LocalDateTime checkIn, LocalDateTime scheduledStart) {
        return checkIn.isAfter(scheduledStart) ? checkIn : scheduledStart;
    }

    /**
     * The queue number the new patient takes: the number of the first waiting patient (in queue order) whose queue
     * time is later than {@code mine}, who moves back with everyone after. Null when the new patient goes last.
     * A patient sent back by the doctor ("not present") keeps a place at the end and is not moved forward again.
     */
    static Integer firstLaterInQueue(List<Appointment> waiting, LocalDateTime mine) {
        for (Appointment other : waiting) {
            if (other.getQueueNumber() != null
                    && queueTime(other.getCheckInTime(), other.getScheduledStart()).isAfter(mine)) {
                return other.getQueueNumber();
            }
        }
        return null;
    }

    /**
     * Marks a booked appointment as NoShow 30 minutes after the start: the patient has not come, or has checked in
     * but left before the exam (called in and not present). A visit in exam cannot be marked.
     * It is kept apart from a cancel made by the patient (for reports).
     */
    @Transactional
    public AppointmentRow markNoShow(AuthenticatedUser staff, Integer appointmentId, String ip) {
        Appointment appointment = appointmentRepository.findWithPeople(appointmentId)
                .orElseThrow(() -> new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND));
        if (!AppointmentService.BOOKED.equals(appointment.getStatus())) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_OPEN);
        }
        if (appointment.getExamStartedAt() != null) {
            throw new ApiException(ErrorCode.PATIENT_IN_EXAM);
        }
        LocalDateTime now = LocalDateTime.now(AppointmentService.CLINIC_ZONE);
        if (now.isBefore(appointment.getScheduledStart().plus(NO_SHOW_AFTER))) {
            throw new ApiException(ErrorCode.NO_SHOW_TOO_EARLY);
        }
        if (appointmentRepository.markNoShow(appointmentId) == 0) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_OPEN);
        }
        Patient patient = appointment.getPatient();
        User patientUser = userRepository.findById(patient.getUserId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient account not found"));
        auditLogService.record(staff.userId(), MARK_NO_SHOW, TARGET, appointmentId.longValue(), null, ip);
        return new AppointmentRow(appointmentId, appointment.getScheduledStart(), appointment.getScheduledEnd(),
                "NoShow", appointment.getCheckInTime(), patient.getPatientId(), patient.getPatientCode(), patientUser.getFullName(),
                patientUser.getPhone(), appointment.getDoctor().getDoctorId(),
                appointment.getDoctor().getUser().getFullName(), appointment.getReason(),
                appointment.getQueueNumber(), null,
                patient.getResponsibleDoctorId(), responsibleDoctorName(patient));
    }

    /** In-app notification to the doctor that the patient has arrived (UI text is Vietnamese). */
    private void notifyDoctor(User doctorUser, Appointment appointment, Patient patient, User patientUser) {
        Notification notification = new Notification();
        notification.setRecipientUser(doctorUser);
        notification.setNotificationType(NOTIFICATION_TYPE);
        notification.setTitle("Bệnh nhân đã check-in");
        notification.setContent(String.format("%s (%s) đã đến cho lịch khám %s ngày %s.",
                patientUser.getFullName(), patient.getPatientCode(),
                appointment.getScheduledStart().format(TIME), appointment.getScheduledStart().format(DATE)));
        notification.setReferenceType(TARGET);
        notification.setReferenceId(appointment.getAppointmentId().longValue());
        notification.setIsRead(false);
        notificationRepository.save(notification);
    }

    private static LocalDate today() {
        return LocalDate.now(AppointmentService.CLINIC_ZONE);
    }
}
