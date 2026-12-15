package com.ecare.backend.scheduler;

import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.entity.Prescription;
import com.ecare.backend.entity.User;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import com.ecare.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * In-app reminders at the scheduled time, +30m and +60m.
 * Unconfirmed doses become missed only after their clinic day has ended.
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
    private final PrescriptionRepository prescriptionRepository;
    private final Clock clinicClock;

    /**
     * Runs every minute. Delivery progress and notifications commit together under
     * the prescription lock shared with intake confirmation and stopping.
     */
    @Scheduled(fixedRate = 60_000)
    @Transactional
    public void sendMedicationReminders() {
        sendMedicationRemindersAt(() -> LocalDateTime.now(clinicClock));
    }

    /**
     * Runs every minute: marks yesterday's remaining Pending doses as Missed
     * and notifies accepted family members.
     */
    @Scheduled(fixedRate = 60_000)
    @Transactional
    public void markMissedDoses() {
        LocalDateTime now = LocalDateTime.now(clinicClock);
        markMissedDosesAt(now);
    }

    void sendMedicationRemindersAt(LocalDateTime now) {
        sendMedicationRemindersAt(() -> now);
    }

    private void sendMedicationRemindersAt(Supplier<LocalDateTime> currentTime) {
        LocalDateTime now = currentTime.get();
        LocalDateTime dayStart = now.toLocalDate().atStartOfDay();
        LocalDateTime windowStart = now.minusMinutes(90);
        if (windowStart.isBefore(dayStart)) windowStart = dayStart;
        // Select IDs, then reload after locking; a batch entity may be stale after waiting.
        for (Long doseId : medicationDoseRepository.findReminderDoseIds(windowStart, now)) {
            MedicationDose dose = findDoseUnderPrescriptionLock(doseId).orElse(null);
            if (dose == null || !STATUS_PENDING.equals(dose.getStatus())) continue;
            // A lock wait can cross midnight or the next reminder boundary.
            LocalDateTime deliveryTime = currentTime.get();
            PrescriptionItem item = dose.getPrescriptionItem();
            if (!"Active".equals(item.getPrescription().getStatus()) || !item.isCurrent()
                    || !dose.getScheduledAt().toLocalDate().equals(deliveryTime.toLocalDate())) continue;
            long lateMinutes = Duration.between(dose.getScheduledAt(), deliveryTime).toMinutes();
            if (deliveryTime.isBefore(dose.getScheduledAt()) || lateMinutes >= 90) continue;
            int slot = (int) (lateMinutes / 30) + 1;
            if (dose.getReminderSlot() >= slot) continue;
            User elderly = userRepository.findById(dose.getPatient().getUserId()).orElse(null);
            if (elderly == null) continue;

            String medicineSummary = describeMedicine(item);
            String content = (slot == 1 ? "Đến giờ uống " : "Bạn chưa xác nhận uống ")
                    + medicineSummary + ", theo lịch lúc "
                    + dose.getScheduledAt().format(DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy"));
            // After downtime, send only the current slot; do not replay old reminders in a burst.
            dose.setReminderSlot(slot);
            medicationDoseRepository.save(dose);
            saveNotification(elderly, TYPE_MEDICATION_REMINDER, "Nhắc uống thuốc", content, doseId);
        }
    }

    void markMissedDosesAt(LocalDateTime now) {
        LocalDateTime cutoff = now.toLocalDate().atStartOfDay();
        for (Long doseId : medicationDoseRepository.findPendingDoseIdsBefore(cutoff)) {
            MedicationDose dose = findDoseUnderPrescriptionLock(doseId).orElse(null);
            if (dose == null || !STATUS_PENDING.equals(dose.getStatus())
                    || medicationDoseRepository.markMissedIfPending(doseId, cutoff) == 0) continue;
            dose.setStatus(STATUS_MISSED);
            medicationDoseRepository.save(dose);

            Patient patient = dose.getPatient();
            String patientName = userRepository.findById(patient.getUserId()).orElseThrow().getFullName();
            String medicineName = dose.getPrescriptionItem().getMedicineName();
            String title = "Chưa xác nhận uống thuốc hôm trước";
            String content = "Người nhà " + patientName + " chưa xác nhận uống " + medicineName + ".";

            List<User> familyUsers = familyLinkRepository.findAcceptedFamilyMemberUsers(patient.getPatientId());
            for (User familyUser : familyUsers) {
                createNotificationIfAbsent(
                        familyUser, TYPE_MEDICATION_MISSED, title, content, dose.getDoseId());
            }
        }
    }

    private Optional<MedicationDose> findDoseUnderPrescriptionLock(Long doseId) {
        Optional<Integer> prescriptionId = medicationDoseRepository.findPrescriptionIdByDoseId(doseId);
        if (prescriptionId.isEmpty()) return Optional.empty();
        Optional<Prescription> prescription = prescriptionRepository.findByIdForUpdate(prescriptionId.get());
        return prescription.isEmpty() ? Optional.empty() : medicationDoseRepository.findById(doseId);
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
        saveNotification(recipient, notificationType, title, content, doseId);
    }

    private void saveNotification(User recipient, String notificationType, String title, String content, Long doseId) {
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
