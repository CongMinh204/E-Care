package com.ecare.backend.scheduler;

import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.entity.User;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.NursingCareOrderRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import com.ecare.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.repository.query.Param;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Background jobs for medication reminders and missed-dose detection (BR-05).
 * Missed-dose window defaults to 30 minutes in code/config per SRS section 5.1.
 */
@Component
@RequiredArgsConstructor
public class MedicationScheduler {

    public static final String TYPE_MEDICATION_REMINDER = "MEDICATION_REMINDER";
    public static final String TYPE_MEDICATION_MISSED = "MEDICATION_MISSED";
    public static final String REF_MEDICATION_DOSE = "MedicationDose";

    private static final String STATUS_PENDING = "Pending";
    private static final String STATUS_MISSED = "Missed";

    private final MedicationDoseRepository medicationDoseRepository;
    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final NursingCareOrderRepository nursingCareOrderRepository;
    private final PrescriptionRepository prescriptionRepository;

    @Value("${ecare.medication.missed-dose-minutes:30}")
    private long missedDoseMinutes = 30L;

    /**
     * Runs every minute: sends in-app reminders for Pending doses due in the current minute
     * to the elderly patient and any nurse currently checked in on a care order for that patient.
     */
    @Scheduled(fixedRate = 60_000) // run automatically in each 60 seconds 
    @Transactional
    public void sendMedicationReminders() {
        LocalDateTime now = LocalDateTime.now();
        sendMedicationRemindersAt(now);
    }

    /**
     * Runs every minute (BR-05): marks Pending doses overdue by more than missedDoseMinutes
     * as Missed and notifies all linked family members (Accepted).
     */
    @Scheduled(fixedRate = 60_000)
    @Transactional
    public void markMissedDoses() {
        LocalDateTime now = LocalDateTime.now();
        markMissedDosesAt(now);
    }

    void sendMedicationRemindersAt(LocalDateTime now) {
        LocalDateTime windowStart = now.minusMinutes(1);
        List<MedicationDose> dueDoses = medicationDoseRepository
                .findByStatusAndScheduledAtBetween(STATUS_PENDING, windowStart, now);

        for (MedicationDose dose : dueDoses) {
            Patient patient = dose.getPatient();
            String medicineSummary = describeMedicine(dose.getPrescriptionItem());
            String title = "Nhắc uống thuốc";
            String content = "Đến giờ uống " + medicineSummary + ", theo lịch lúc "
                    + dose.getScheduledAt().format(DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy"));

            //tìm tài khoản bệnh nhân và tạo thông báo 
            userRepository.findById(patient.getUserId())
                    .ifPresent(elderly -> createNotificationIfAbsent(
                            elderly, TYPE_MEDICATION_REMINDER, title, content, dose.getDoseId()));
 
            List<User> checkedInNurses = nursingCareOrderRepository.findCheckedInNurseUsers(patient.getPatientId());
            for (User nurse : checkedInNurses) {
                createNotificationIfAbsent(
                        nurse, TYPE_MEDICATION_REMINDER, title, content, dose.getDoseId());
            }
        }
    }

    void markMissedDosesAt(LocalDateTime now) {
        LocalDateTime cutoff = now.minusMinutes(missedDoseMinutes);
        List<MedicationDose> overdueDoses = medicationDoseRepository
                .findByStatusAndScheduledAtBefore(STATUS_PENDING, cutoff);

        for (MedicationDose dose : overdueDoses) {
            // Share the course lock with edits/intake; the batch's earlier Pending read may be stale.
            Integer prescriptionId = dose.getPrescriptionItem().getPrescription().getPrescriptionId();
            if (prescriptionRepository.findByIdForUpdate(prescriptionId).isEmpty()
                    || medicationDoseRepository.markMissedIfPending(dose.getDoseId(), cutoff) == 0) continue;
            dose.setStatus(STATUS_MISSED);
            medicationDoseRepository.save(dose);

            Patient patient = dose.getPatient();
            String medicineSummary = describeMedicine(dose.getPrescriptionItem());
            String title = "Bỏ lỡ liều thuốc";
            String content = "Bệnh nhân " + patient.getPatientCode()
                    + " chưa xác nhận uống " + medicineSummary + ", theo lịch lúc "
                    + dose.getScheduledAt().format(DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy"));

            List<User> familyUsers = familyLinkRepository.findAcceptedFamilyMemberUsers(patient.getPatientId());
            for (User familyUser : familyUsers) {
                createNotificationIfAbsent(
                        familyUser, TYPE_MEDICATION_MISSED, title, content, dose.getDoseId());
            }
        }
    }

    /**
     * Tạo thông báo nếu thông báo đó chưa tồn tại.
     *
     * @param recipient người nhận thông báo
     */
    private void createNotificationIfAbsent(User recipient, String notificationType,
                                            String title, String content, Long doseId) {
        boolean exists = notificationRepository
                .existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
                        recipient.getUserId(), notificationType, REF_MEDICATION_DOSE, doseId);
        if (exists) {
            return;
        }
        Notification notification = new Notification();
        notification.setRecipientUser(recipient);
        notification.setNotificationType(notificationType);
        notification.setTitle(title);
        notification.setContent(content);
        notification.setReferenceType(REF_MEDICATION_DOSE);
        notification.setReferenceId(doseId);
        notification.setIsRead(false);
        notificationRepository.save(notification);
    }

    private String describeMedicine(PrescriptionItem item) {
        if (item == null) {
            return "thuốc";
        }
        return item.getMedicineName() + " " + item.getDosage() + " " + item.getUnit();
    }
}
