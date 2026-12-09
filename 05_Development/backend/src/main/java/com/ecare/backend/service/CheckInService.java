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
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-65 Check In Patient (ST_CheckIn). The staff member checks the patient's identity at the desk, then checks in
 * today's booked appointment: the system saves {@code check_in_time} and notifies the doctor. The status stays
 * Booked ("checked in" is not a status). If the identity is not valid the staff member does not check in.
 */
@Service
@RequiredArgsConstructor
public class CheckInService {

    static final String CHECK_IN_PATIENT = "CHECK_IN_PATIENT";
    static final String NOTIFICATION_TYPE = "APPOINTMENT_CHECK_IN";
    static final String TARGET = "Appointment";
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final AppointmentRepository appointmentRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final AuditLogService auditLogService;

    /** Appointments (not cancelled) of one day, today when empty, optionally of one doctor. */
    @Transactional(readOnly = true)
    public CheckInListResponse list(LocalDate date, Integer doctorId) {
        LocalDate day = date != null ? date : today();
        List<AppointmentRow> rows = appointmentRepository.findRows(
                day.atStartOfDay(), day.plusDays(1).atStartOfDay(), doctorId);
        long checkedIn = rows.stream().filter(r -> r.checkInTime() != null).count();
        long waiting = rows.stream()
                .filter(r -> r.checkInTime() == null && AppointmentService.BOOKED.equals(r.status()))
                .count();
        return new CheckInListResponse(day, rows.size(), checkedIn, waiting, rows);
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
        if (appointmentRepository.markCheckedIn(appointmentId, now) == 0) {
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
                doctorUser.getFullName());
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
