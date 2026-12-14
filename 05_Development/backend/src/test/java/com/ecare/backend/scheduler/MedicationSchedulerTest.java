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
import com.ecare.backend.repository.NursingCareOrderRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MedicationSchedulerTest {

    @Mock
    private MedicationDoseRepository medicationDoseRepository;
    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private FamilyLinkRepository familyLinkRepository;
    @Mock
    private NursingCareOrderRepository nursingCareOrderRepository;
    @Mock
    private PrescriptionRepository prescriptionRepository;

    private MedicationScheduler scheduler;

    @BeforeEach
    void setUp() {
        scheduler = new MedicationScheduler(
                medicationDoseRepository,
                notificationRepository,
                userRepository,
                familyLinkRepository,
                nursingCareOrderRepository,
                prescriptionRepository
        );
    }

    @Test
    void reminderNotifiesElderlyAndCheckedInNurseOnce() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 9, 8, 0, 30);
        Patient patient = samplePatient(1, 101);
        MedicationDose dose = sampleDose(500L, patient, LocalDateTime.of(2026, 12, 9, 8, 0));
        User elderly = sampleUser(101, "Nguyen Van A");
        User nurse = sampleUser(401, "Nurse Lan");

        when(medicationDoseRepository.findByStatusAndScheduledAtBetween("Pending", now.minusMinutes(1), now))
                .thenReturn(List.of(dose));
        when(userRepository.findById(101)).thenReturn(Optional.of(elderly));
        when(nursingCareOrderRepository.findCheckedInNurseUsers(1)).thenReturn(List.of(nurse));
        when(notificationRepository.existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
                eq(101), eq(MedicationScheduler.TYPE_MEDICATION_REMINDER), eq(MedicationScheduler.REF_MEDICATION_DOSE), eq(500L)))
                .thenReturn(false);
        when(notificationRepository.existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
                eq(401), eq(MedicationScheduler.TYPE_MEDICATION_REMINDER), eq(MedicationScheduler.REF_MEDICATION_DOSE), eq(500L)))
                .thenReturn(false);

        scheduler.sendMedicationRemindersAt(now);

        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, times(2)).save(captor.capture());
        List<Notification> saved = captor.getAllValues();
        assertThat(saved).extracting(n -> n.getRecipientUser().getUserId()).containsExactly(101, 401);
        assertThat(saved).allSatisfy(n -> {
            assertThat(n.getNotificationType()).isEqualTo(MedicationScheduler.TYPE_MEDICATION_REMINDER);
            assertThat(n.getTitle()).isEqualTo("Nhắc uống thuốc");
            assertThat(n.getContent()).isEqualTo(
                    "Đến giờ uống Amlodipine 5 mg, theo lịch lúc 08:00 09/12/2026");
            assertThat(n.getReferenceId()).isEqualTo(500L);
            assertThat(n.getIsRead()).isFalse();
        });
    }

    @Test
    void reminderUsesVietnameseFallbackWhenMedicineDetailsAreUnavailable() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 9, 8, 0, 30);
        Patient patient = samplePatient(1, 101);
        MedicationDose dose = sampleDose(500L, patient, LocalDateTime.of(2026, 12, 9, 8, 0));
        dose.setPrescriptionItem(null);
        User elderly = sampleUser(101, "Nguyen Van A");

        when(medicationDoseRepository.findByStatusAndScheduledAtBetween("Pending", now.minusMinutes(1), now))
                .thenReturn(List.of(dose));
        when(userRepository.findById(101)).thenReturn(Optional.of(elderly));

        scheduler.sendMedicationRemindersAt(now);

        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(captor.capture());
        assertThat(captor.getValue().getTitle()).isEqualTo("Nhắc uống thuốc");
        assertThat(captor.getValue().getContent()).isEqualTo(
                "Đến giờ uống thuốc, theo lịch lúc 08:00 09/12/2026");
    }

    @Test
    void reminderSkipsDuplicateNotificationWhenAlreadySent() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 9, 8, 0, 30);
        Patient patient = samplePatient(1, 101);
        MedicationDose dose = sampleDose(500L, patient, LocalDateTime.of(2026, 12, 9, 8, 0));
        User elderly = sampleUser(101, "Nguyen Van A");

        when(medicationDoseRepository.findByStatusAndScheduledAtBetween("Pending", now.minusMinutes(1), now))
                .thenReturn(List.of(dose));
        when(userRepository.findById(101)).thenReturn(Optional.of(elderly));
        when(nursingCareOrderRepository.findCheckedInNurseUsers(1)).thenReturn(List.of());
        when(notificationRepository.existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
                101, MedicationScheduler.TYPE_MEDICATION_REMINDER, MedicationScheduler.REF_MEDICATION_DOSE, 500L))
                .thenReturn(true);

        scheduler.sendMedicationRemindersAt(now);

        verify(notificationRepository, never()).save(any(Notification.class));
    }

    @Test
    void missedDoseJobMarksOverduePendingDoseMissedAndNotifiesAcceptedFamily() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 9, 8, 35);
        LocalDateTime expectedCutoff = now.minusMinutes(30);
        Patient patient = samplePatient(1, 101);
        MedicationDose overdue = sampleDose(501L, patient, LocalDateTime.of(2026, 12, 9, 8, 0));
        User family1 = sampleUser(201, "Con Trai");
        User family2 = sampleUser(202, "Con Gai");

        when(medicationDoseRepository.findByStatusAndScheduledAtBefore("Pending", expectedCutoff))
                .thenReturn(List.of(overdue));
        when(prescriptionRepository.findByIdForUpdate(55)).thenReturn(Optional.of(Prescription.builder().prescriptionId(55).build()));
        when(medicationDoseRepository.markMissedIfPending(501L, expectedCutoff)).thenReturn(1);
        when(familyLinkRepository.findAcceptedFamilyMemberUsers(1)).thenReturn(List.of(family1, family2));
        when(notificationRepository.existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
                any(), eq(MedicationScheduler.TYPE_MEDICATION_MISSED), eq(MedicationScheduler.REF_MEDICATION_DOSE), eq(501L)))
                .thenReturn(false);

        scheduler.markMissedDosesAt(now);

        assertThat(overdue.getStatus()).isEqualTo("Missed");
        verify(medicationDoseRepository).save(overdue);

        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, times(2)).save(captor.capture());
        assertThat(captor.getAllValues())
                .extracting(n -> n.getRecipientUser().getUserId())
                .containsExactly(201, 202);
        assertThat(captor.getAllValues()).allSatisfy(n -> {
            assertThat(n.getNotificationType()).isEqualTo(MedicationScheduler.TYPE_MEDICATION_MISSED);
            assertThat(n.getTitle()).isEqualTo("Bỏ lỡ liều thuốc");
            assertThat(n.getContent()).isEqualTo(
                    "Bệnh nhân PT-001 chưa xác nhận uống Amlodipine 5 mg, theo lịch lúc 08:00 09/12/2026");
            assertThat(n.getReferenceId()).isEqualTo(501L);
        });
    }

    @Test
    void missedDoseJobSkipsAStalePendingReadAfterAnotherTransactionHandledIt() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 9, 8, 35);
        MedicationDose stale = sampleDose(501L, samplePatient(1, 101), now.minusHours(1));
        when(medicationDoseRepository.findByStatusAndScheduledAtBefore("Pending", now.minusMinutes(30)))
                .thenReturn(List.of(stale));
        when(prescriptionRepository.findByIdForUpdate(55)).thenReturn(Optional.of(Prescription.builder().prescriptionId(55).build()));
        when(medicationDoseRepository.markMissedIfPending(501L, now.minusMinutes(30))).thenReturn(0);

        scheduler.markMissedDosesAt(now);

        verify(medicationDoseRepository, never()).save(any());
        verify(notificationRepository, never()).save(any());
    }

    private Patient samplePatient(int id, int userId) {
        return Patient.builder()
                .patientId(id)
                .userId(userId)
                .patientCode("PT-001")
                .dateOfBirth(LocalDate.of(1950, 5, 10))
                .gender("Male")
                .status("Active")
                .build();
    }

    private MedicationDose sampleDose(Long id, Patient patient, LocalDateTime scheduledAt) {
        PrescriptionItem item = PrescriptionItem.builder()
                .itemId(77)
                .prescription(Prescription.builder().prescriptionId(55).build())
                .medicineName("Amlodipine")
                .dosage("5")
                .unit("mg")
                .build();
        return MedicationDose.builder()
                .doseId(id)
                .prescriptionItem(item)
                .patient(patient)
                .scheduledAt(scheduledAt)
                .status("Pending")
                .build();
    }

    private User sampleUser(int id, String name) {
        User u = new User();
        u.setUserId(id);
        u.setFullName(name);
        return u;
    }
}
