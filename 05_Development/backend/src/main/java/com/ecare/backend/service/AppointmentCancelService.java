package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.AppointmentResponse;
import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cancelling a medical appointment. The elderly user or a linked family member cancels before the visit starts;
 * Staff cancel any booked appointment the patient has not been checked in for (also a missed one).
 * The slot becomes free again at once, because cancelled appointments are ignored by the slot search.
 */
@Service
@RequiredArgsConstructor
public class AppointmentCancelService {

    static final String CANCELLED = "Cancelled";
    static final String CANCEL_APPOINTMENT = "CANCEL_APPOINTMENT";
    static final String NOTIFICATION_TYPE = "APPOINTMENT_CANCELLED";
    static final String TARGET = "Appointment";
    /** The elderly user or family member must cancel at least this long before the start. */
    static final Duration CANCEL_NOTICE = Duration.ofHours(2);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final AppointmentRepository appointmentRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final AuditLogService auditLogService;

    /** Cancelled by the elderly user or a linked family member, only before the appointment starts. */
    @Transactional
    public AppointmentResponse cancelByPatient(AuthenticatedUser user, Integer appointmentId, String ip) {
        Appointment appointment = appointmentRepository.findWithPeople(appointmentId)
                .orElseThrow(() -> new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND));
        Patient patient = appointment.getPatient();
        boolean allowed = switch (user.role()) {
            case ELDERLY -> user.userId().equals(patient.getUserId());
            case FAMILY_MEMBER -> familyLinkRepository.hasAcceptedFamilyLink(user.userId(), patient.getPatientId());
            default -> false;
        };
        if (!allowed) {
            // Someone else's appointment is answered as not found.
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND);
        }
        requireOpen(appointment);
        LocalDateTime now = LocalDateTime.now(AppointmentService.CLINIC_ZONE);
        if (!appointment.getScheduledStart().isAfter(now)) {
            throw new ApiException(ErrorCode.APPOINTMENT_ALREADY_STARTED);
        }
        // Late cancellations leave a slot nobody else can take in time: the patient must cancel early enough.
        if (appointment.getScheduledStart().isBefore(now.plus(CANCEL_NOTICE))) {
            throw new ApiException(ErrorCode.CANCEL_TOO_LATE);
        }
        markCancelled(appointment);

        User patientUser = requireUser(patient.getUserId());
        notify(appointment.getDoctor().getUser(), appointment, "Lịch khám đã bị hủy",
                String.format("%s (%s) đã hủy lịch khám %s ngày %s.", patientUser.getFullName(),
                        patient.getPatientCode(), time(appointment), date(appointment)));
        auditLogService.record(user.userId(), CANCEL_APPOINTMENT, TARGET, appointmentId.longValue(), null, ip);
        return AppointmentResponse.from(appointment);
    }

    /** Cancelled by Staff (for example at the patient's request by phone, or a missed visit). */
    @Transactional
    public AppointmentRow cancelByStaff(AuthenticatedUser staff, Integer appointmentId, String ip) {
        Appointment appointment = appointmentRepository.findWithPeople(appointmentId)
                .orElseThrow(() -> new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND));
        requireOpen(appointment);
        markCancelled(appointment);

        Patient patient = appointment.getPatient();
        User patientUser = requireUser(patient.getUserId());
        User doctorUser = appointment.getDoctor().getUser();
        String when = String.format("%s ngày %s", time(appointment), date(appointment));
        notify(doctorUser, appointment, "Lịch khám đã bị hủy",
                String.format("Trung tâm đã hủy lịch khám %s của %s (%s).", when, patientUser.getFullName(),
                        patient.getPatientCode()));
        notify(patientUser, appointment, "Lịch khám đã bị hủy",
                String.format("Trung tâm đã hủy lịch khám %s với BS. %s. Bạn có thể đặt lịch khác trong ứng dụng.",
                        when, doctorUser.getFullName()));
        auditLogService.record(staff.userId(), CANCEL_APPOINTMENT, TARGET, appointmentId.longValue(), null, ip);

        return new AppointmentRow(appointmentId, appointment.getScheduledStart(), appointment.getScheduledEnd(),
                appointment.getStatus(), null, patient.getPatientId(), patient.getPatientCode(),
                patientUser.getFullName(), patientUser.getPhone(), appointment.getDoctor().getDoctorId(),
                doctorUser.getFullName(), appointment.getReason(), null, null);
    }

    /** Only a booked appointment whose patient is not checked in yet can be cancelled. */
    private static void requireOpen(Appointment appointment) {
        if (!AppointmentService.BOOKED.equals(appointment.getStatus())) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_OPEN);
        }
        if (appointment.getCheckInTime() != null) {
            throw new ApiException(ErrorCode.ALREADY_CHECKED_IN);
        }
    }

    /** The update only applies if nobody checked the patient in or cancelled a moment earlier. */
    private void markCancelled(Appointment appointment) {
        if (appointmentRepository.markCancelled(appointment.getAppointmentId()) == 0) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_OPEN);
        }
        appointment.setStatus(CANCELLED);
    }

    private User requireUser(Integer userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Account not found"));
    }

    private void notify(User recipient, Appointment appointment, String title, String content) {
        Notification notification = new Notification();
        notification.setRecipientUser(recipient);
        notification.setNotificationType(NOTIFICATION_TYPE);
        notification.setTitle(title);
        notification.setContent(content);
        notification.setReferenceType(TARGET);
        notification.setReferenceId(appointment.getAppointmentId().longValue());
        notification.setIsRead(false);
        notificationRepository.save(notification);
    }

    private static String time(Appointment appointment) {
        return appointment.getScheduledStart().format(TIME);
    }

    private static String date(Appointment appointment) {
        return appointment.getScheduledStart().format(DATE);
    }
}
