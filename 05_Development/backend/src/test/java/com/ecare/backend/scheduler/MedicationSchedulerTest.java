package com.ecare.backend.scheduler;

import com.ecare.backend.entity.*;
import com.ecare.backend.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MedicationSchedulerTest {
    @Mock private MedicationDoseRepository doses;
    @Mock private NotificationRepository notifications;
    @Mock private UserRepository users;
    @Mock private FamilyLinkRepository families;
    @Mock private PrescriptionRepository prescriptions;
    private MedicationScheduler scheduler;
    private final LocalDateTime scheduled = LocalDateTime.of(2026, 12, 15, 8, 0);
    private final Clock clock = Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"));

    @BeforeEach
    void setUp() {
        scheduler = new MedicationScheduler(doses, notifications, users, families, prescriptions, clock);
    }

    @Test
    void deliversExactlyThreeRemindersAcrossRepeatedRunsAndRestart() {
        MedicationDose dose = sampleDose(scheduled);
        reminderCandidate(dose);
        when(users.findById(101)).thenReturn(Optional.of(user(101)));
        for (int minute : new int[]{0, 1, 29, 30}) scheduler.sendMedicationRemindersAt(scheduled.plusMinutes(minute));
        scheduler = new MedicationScheduler(doses, notifications, users, families, prescriptions, clock);
        for (int minute : new int[]{31, 60, 89, 90, 240}) scheduler.sendMedicationRemindersAt(scheduled.plusMinutes(minute));
        assertThat(dose.getReminderSlot()).isEqualTo(3);
        var saved = ArgumentCaptor.forClass(Notification.class);
        verify(notifications, times(3)).save(saved.capture());
        assertThat(saved.getAllValues()).allSatisfy(n -> {
            assertThat(n.getNotificationType()).isEqualTo("MEDICATION_REMINDER");
            assertThat(n.getReferenceType()).isEqualTo("MedicationDose");
            assertThat(n.getReferenceId()).isEqualTo(500L);
            assertThat(n.getRecipientUser().getUserId()).isEqualTo(101);
            assertThat(n.getTitle()).isEqualTo("Nhắc uống thuốc");
        });
        assertThat(saved.getAllValues().get(0).getContent())
                .isEqualTo("Đến giờ uống Amlodipine 5 mg, theo lịch lúc 08:00 15/12/2026");
        assertThat(saved.getAllValues().get(1).getContent())
                .isEqualTo("Bạn chưa xác nhận uống Amlodipine 5 mg, theo lịch lúc 08:00 15/12/2026");
    }

    @Test
    void resumesOnlyCurrentSlotAfterDowntimeWithoutReplayingEarlierSlots() {
        MedicationDose dose = sampleDose(scheduled);
        reminderCandidate(dose);
        when(users.findById(101)).thenReturn(Optional.of(user(101)));
        scheduler.sendMedicationRemindersAt(scheduled.plusMinutes(45));
        scheduler.sendMedicationRemindersAt(scheduled.plusMinutes(46));
        assertThat(dose.getReminderSlot()).isEqualTo(2);
        verify(notifications).save(any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"Taken", "Missed", "Stopped", "Retired", "NextDay", "Future"})
    void skipsIneligibleOrStaleCandidatesAfterAcquiringTheLock(String reason) {
        MedicationDose dose = sampleDose(scheduled);
        switch (reason) {
            case "Taken", "Missed" -> dose.setStatus(reason);
            case "Stopped" -> dose.getPrescriptionItem().getPrescription().setStatus("Cancelled");
            case "Retired" -> dose.getPrescriptionItem().setCurrent(false);
            case "NextDay" -> dose.setScheduledAt(scheduled.minusDays(1));
            case "Future" -> dose.setScheduledAt(scheduled.plusMinutes(1));
        }
        reminderCandidate(dose);
        scheduler.sendMedicationRemindersAt(scheduled);
        verify(notifications, never()).save(any());
        verify(doses, never()).save(any());
    }

    @Test
    void stopsLateNightRemindersAtMidnight() {
        MedicationDose dose = sampleDose(scheduled.withHour(23).withMinute(50));
        reminderCandidate(dose);
        when(users.findById(101)).thenReturn(Optional.of(user(101)));
        scheduler.sendMedicationRemindersAt(dose.getScheduledAt());
        scheduler.sendMedicationRemindersAt(dose.getScheduledAt().plusMinutes(30));
        verify(notifications).save(any());
        verify(doses).findReminderDoseIds(scheduled.plusDays(1).toLocalDate().atStartOfDay(),
                dose.getScheduledAt().plusMinutes(30));
    }

    @Test
    void lockWaitCrossingMidnightDoesNotDeliverYesterdaysReminder() {
        Clock movingClock = mock(Clock.class);
        when(movingClock.getZone()).thenReturn(ZoneId.of("Asia/Ho_Chi_Minh"));
        when(movingClock.instant()).thenReturn(Instant.parse("2026-12-15T16:59:59Z"),
                Instant.parse("2026-12-15T17:00:01Z"));
        scheduler = new MedicationScheduler(doses, notifications, users, families, prescriptions, movingClock);
        reminderCandidate(sampleDose(scheduled.withHour(23).withMinute(50)));
        scheduler.sendMedicationReminders();
        verify(notifications, never()).save(any());
    }

    @Test
    void missingPatientAccountDoesNotConsumeReminderSlot() {
        MedicationDose dose = sampleDose(scheduled);
        reminderCandidate(dose);
        scheduler.sendMedicationRemindersAt(scheduled);
        assertThat(dose.getReminderSlot()).isZero();
        verify(notifications, never()).save(any());
    }

    @Test
    void missedJobUsesStartOfClinicDayInsteadOfThirtyMinutesAgo() {
        LocalDateTime now = scheduled.plusDays(1).toLocalDate().atStartOfDay();
        MedicationDose dose = sampleDose(scheduled);
        dose.getPrescriptionItem().setMedicineName("Amlodipine (Amlor) 5mg");
        dose.getPrescriptionItem().setDosage("1");
        dose.getPrescriptionItem().setUnit("Viên");
        when(doses.findPendingDoseIdsBefore(now)).thenReturn(List.of(500L));
        lockedDose(dose);
        when(doses.markMissedIfPending(500L, now)).thenReturn(1);
        User patientUser = user(101);
        patientUser.setFullName("Phan Văn Bình");
        when(users.findById(101)).thenReturn(Optional.of(patientUser));
        when(families.findAcceptedFamilyMemberUsers(1)).thenReturn(List.of(user(201), user(202)));
        scheduler.markMissedDosesAt(now);
        assertThat(dose.getStatus()).isEqualTo("Missed");
        var saved = ArgumentCaptor.forClass(Notification.class);
        verify(notifications, times(2)).save(saved.capture());
        assertThat(saved.getAllValues()).allSatisfy(n -> {
            assertThat(n.getNotificationType()).isEqualTo("MEDICATION_MISSED");
            assertThat(n.getTitle()).isEqualTo("Chưa xác nhận uống thuốc hôm trước");
            assertThat(n.getContent())
                    .isEqualTo("Người nhà Phan Văn Bình chưa xác nhận uống Amlodipine (Amlor) 5mg.");
        });
    }

    @Test
    void doesNotMarkAnyOfTodaysDosesMissedEvenLateAtNight() {
        scheduler.markMissedDosesAt(scheduled.withHour(23).withMinute(59));
        verify(doses).findPendingDoseIdsBefore(scheduled.toLocalDate().atStartOfDay());
        verify(doses, never()).markMissedIfPending(any(), any());
        verify(notifications, never()).save(any());
    }

    @Test
    void missedJobRechecksPendingAfterWaitingForConfirmation() {
        MedicationDose dose = sampleDose(scheduled);
        dose.setStatus("Taken");
        LocalDateTime cutoff = scheduled.plusDays(1).toLocalDate().atStartOfDay();
        when(doses.findPendingDoseIdsBefore(cutoff)).thenReturn(List.of(500L));
        lockedDose(dose);
        scheduler.markMissedDosesAt(cutoff);
        verify(doses, never()).markMissedIfPending(any(), any());
        verify(notifications, never()).save(any());
    }

    @Test
    void deletedCandidateIsSkippedAfterStop() {
        when(doses.findReminderDoseIds(any(), any())).thenReturn(List.of(500L));
        scheduler.sendMedicationRemindersAt(scheduled);
        verify(notifications, never()).save(any());
    }

    private void reminderCandidate(MedicationDose dose) {
        when(doses.findReminderDoseIds(any(), any())).thenReturn(List.of(dose.getDoseId()));
        lockedDose(dose);
    }

    private void lockedDose(MedicationDose dose) {
        when(doses.findPrescriptionIdByDoseId(dose.getDoseId())).thenReturn(Optional.of(55));
        when(prescriptions.findByIdForUpdate(55)).thenReturn(Optional.of(dose.getPrescriptionItem().getPrescription()));
        when(doses.findById(dose.getDoseId())).thenReturn(Optional.of(dose));
    }

    private MedicationDose sampleDose(LocalDateTime time) {
        Patient patient = Patient.builder().patientId(1).userId(101).patientCode("PT-001").build();
        Prescription prescription = Prescription.builder().prescriptionId(55).status("Active").build();
        PrescriptionItem item = PrescriptionItem.builder().itemId(77).prescription(prescription)
                .medicineName("Amlodipine").dosage("5").unit("mg").build();
        return MedicationDose.builder().doseId(500L).patient(patient).prescriptionItem(item)
                .scheduledAt(time).status("Pending").build();
    }

    private User user(int id) {
        User user = new User();
        user.setUserId(id);
        return user;
    }
}
