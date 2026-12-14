package com.ecare.backend.service;

import com.ecare.backend.dto.notification.NotificationResponse;
import com.ecare.backend.dto.patient.AppointmentReminderRequest;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

@Service
@RequiredArgsConstructor
public class AppointmentReminderService {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    private final PatientRepository patients;
    private final PatientAccessService access;
    private final AppointmentRepository appointments;
    private final UserRepository users;
    private final NotificationRepository notifications;
    private final AuditLogService auditLog;
    private final Clock clinicClock;

    @Transactional
    public NotificationResponse send(CurrentActor actor, Integer patientId, AppointmentReminderRequest request) {
        var patient = patients.findByIdForUpdate(patientId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        var doctorId = access.requireResponsibleDoctor(actor, patient);
        var now = LocalDateTime.now(clinicClock.withZone(AppointmentService.CLINIC_ZONE));
        if (request.date().isBefore(now.toLocalDate())) {
            throw new ApiException(ErrorCode.REMINDER_DATE_PAST);
        }

        var booking = appointments.findNextBooking(patientId, doctorId, now).orElse(null);
        boolean followUp = appointments.findLatestCompletedForPatient(patientId).isPresent();
        var notification = new Notification();
        notification.setRecipientUser(users.getReferenceById(patient.getUserId()));
        notification.setNotificationType("APPOINTMENT_REMINDER");
        notification.setTitle(followUp ? "Nhắc tái khám" : "Nhắc lịch khám");

        String date = request.date().format(DATE);
        String content;
        if (booking != null) {
            var start = booking.getScheduledStart();
            if (!start.equals(request.bookedAt()) || !start.toLocalDate().equals(request.date())) {
                throw new ApiException(ErrorCode.REMINDER_BOOKING_CHANGED);
            }
            notification.setReferenceType("Appointment");
            notification.setReferenceId(booking.getAppointmentId().longValue());
            String visit = followUp ? "tái khám" : "đến khám";
            content = "Bác nhớ " + visit + " lúc " + start.format(TIME) + " ngày " + date + " nhé.";
        } else {
            // Never turn a cancelled appointment into a suggested visit silently.
            if (request.bookedAt() != null || !followUp) {
                throw new ApiException(ErrorCode.REMINDER_BOOKING_CHANGED);
            }
            content = "Bác sĩ đề nghị bác tái khám ngày " + date + ". Bác nhớ đặt lịch trước khi đến nhé.";
        }
        if (request.note() != null && !request.note().isBlank()) {
            content += " " + request.note().strip();
        }
        notification.setContent(content);
        var saved = notifications.save(notification);
        auditLog.recordInTransaction(actor.userId(), "SEND_APPOINTMENT_REMINDER", "Notification",
                saved.getId(), "Patient " + patientId, actor.ipAddress());
        return NotificationResponse.from(saved);
    }
}
