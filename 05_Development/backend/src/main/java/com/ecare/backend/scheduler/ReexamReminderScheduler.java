package com.ecare.backend.scheduler;

import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reminds the patient and linked family members (Accepted) to book the re-examination the doctor asked for
 * ({@code Appointment.suggested_reexam_date} of a completed visit): a first reminder 7 days before the date and
 * a last one the day before. Nothing is sent when the patient already has a booked or completed appointment
 * after that visit. In-app notifications only (no push).
 *
 * <p>Runs every hour from 7:00 to 21:00 (no reminders at night). A reminder is sent once per person and kind,
 * so a back end that was off at the planned time still sends it at the next run.
 */
@Component
@RequiredArgsConstructor
public class ReexamReminderScheduler {

    public static final String TYPE_FIRST = "REEXAM_REMINDER";
    public static final String TYPE_LAST = "REEXAM_REMINDER_LAST";
    static final String REFERENCE_TYPE = "Appointment";
    /** The first reminder this many days before the re-examination date (time to book a free slot). */
    static final int FIRST_DAYS_BEFORE = 7;
    /** The last reminder this many days before. */
    static final int LAST_DAYS_BEFORE = 1;
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final AppointmentRepository appointmentRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    @Scheduled(cron = "0 0 7-21 * * *", zone = "Asia/Ho_Chi_Minh")
    @Transactional
    public void sendReexamReminders() {
        remindAt(LocalDate.now(CLINIC_ZONE));
    }

    void remindAt(LocalDate today) {
        List<Appointment> due = appointmentRepository.findReexamsDue(today, today.plusDays(FIRST_DAYS_BEFORE));
        for (Appointment visit : due) {
            Patient patient = visit.getPatient();
            if (appointmentRepository.hasVisitAfter(patient.getPatientId(), visit.getScheduledStart())) {
                continue;
            }
            LocalDate date = visit.getSuggestedReexamDate();
            long daysLeft = ChronoUnit.DAYS.between(today, date);
            String type = daysLeft <= LAST_DAYS_BEFORE ? TYPE_LAST : TYPE_FIRST;
            String when = daysLeft == 0 ? "hôm nay" : daysLeft == 1 ? "ngày mai" : "còn " + daysLeft + " ngày";
            String doctor = visit.getDoctor().getUser().getFullName();
            String title = daysLeft <= LAST_DAYS_BEFORE ? "Sắp đến ngày tái khám" : "Nhắc đặt lịch tái khám";

            User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
            if (patientUser != null) {
                send(patientUser, type, title, String.format(
                        "Theo hẹn của BS. %s, bạn tái khám ngày %s (%s). Nếu chưa đặt, hãy đặt lịch khám trong ứng dụng.",
                        doctor, date.format(DATE), when), visit);
            }
            String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();
            for (User family : familyLinkRepository.findAcceptedFamilyMemberUsers(patient.getPatientId())) {
                send(family, type, title, String.format(
                        "Theo hẹn của BS. %s, %s tái khám ngày %s (%s). Nếu chưa đặt, hãy đặt lịch khám giúp người thân.",
                        doctor, patientName, date.format(DATE), when), visit);
            }
        }
    }

    /** Saves the reminder unless this person already has this kind of reminder for the visit. */
    private void send(User recipient, String type, String title, String content, Appointment visit) {
        long visitId = visit.getAppointmentId().longValue();
        if (notificationRepository.existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
                recipient.getUserId(), type, REFERENCE_TYPE, visitId)) {
            return;
        }
        Notification notification = new Notification();
        notification.setRecipientUser(recipient);
        notification.setNotificationType(type);
        notification.setTitle(title);
        notification.setContent(content);
        notification.setReferenceType(REFERENCE_TYPE);
        notification.setReferenceId(visitId);
        notification.setIsRead(false);
        notificationRepository.save(notification);
    }
}
