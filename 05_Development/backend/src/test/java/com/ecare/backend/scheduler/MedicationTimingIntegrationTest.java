package com.ecare.backend.scheduler;

import com.ecare.backend.entity.*;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.service.AuditLogService;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.MedicationDoseService;
import com.ecare.backend.service.PrescriptionService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:medication-timing;MODE=MSSQLServer;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000",
        "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa",
        "spring.datasource.password=", "spring.jpa.hibernate.ddl-auto=create-drop", "ecare.serial.enabled=false"
})
@Import(MedicationTimingIntegrationTest.TestTime.class)
@DirtiesContext
class MedicationTimingIntegrationTest {
    @TestConfiguration(proxyBeanMethods = false)
    static class TestTime {
        @Bean @Primary Clock medicationTestClock() {
            return Clock.fixed(Instant.parse("2026-12-15T01:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
        }
    }
    @Autowired private EntityManager entities;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private MedicationScheduler scheduler;
    @Autowired private MedicationDoseService intake;
    @Autowired private PrescriptionService prescriptions;
    @Autowired private MedicationDoseRepository doses;
    @MockitoSpyBean private NotificationRepository notifications;
    @MockitoBean private AuditLogService audit;
    private static int sequence;
    private final LocalDateTime due = LocalDateTime.of(2026, 12, 15, 8, 0);

    @Test
    void reminderProgressIsPersistedAcrossTransactionsAndStopsAfterIntake() {
        var tx = new TransactionTemplate(transactionManager);
        Fixture f = tx.execute(status -> seed());
        tx.executeWithoutResult(status -> scheduler.sendMedicationRemindersAt(due));
        tx.executeWithoutResult(status -> scheduler.sendMedicationRemindersAt(due.plusMinutes(30)));
        tx.executeWithoutResult(status -> {
            assertThat(doses.findById(f.doseId()).orElseThrow().getReminderSlot()).isEqualTo(2);
            assertThat(reminderCount(f)).isEqualTo(2);
            intake.confirmDose(new CurrentActor(f.patientUserId(), "Elderly", "test"), f.doseId());
        });
        tx.executeWithoutResult(status -> scheduler.sendMedicationRemindersAt(due.plusMinutes(60)));
        tx.executeWithoutResult(status -> {
            assertThat(doses.findById(f.doseId()).orElseThrow().getStatus()).isEqualTo("Taken");
            assertThat(reminderCount(f)).isEqualTo(2);
        });
    }

    @Test
    void stoppedCourseReceivesNoReminderForItsRemainingPastPendingDose() {
        var tx = new TransactionTemplate(transactionManager);
        Fixture f = tx.execute(status -> seed());
        tx.executeWithoutResult(status -> prescriptions.stopPrescription(
                new CurrentActor(f.doctorUserId(), "Doctor", "test"), f.rxId()));
        tx.executeWithoutResult(status -> scheduler.sendMedicationRemindersAt(due.plusMinutes(30)));
        tx.executeWithoutResult(status -> assertThat(reminderCount(f)).isZero());
    }

    @Test
    void pendingDoseRemainsUnmissedUntilTheNextClinicDay() {
        var tx = new TransactionTemplate(transactionManager);
        Fixture f = tx.execute(status -> seed());
        tx.executeWithoutResult(status -> scheduler.markMissedDosesAt(due.withHour(23).withMinute(59)));
        tx.executeWithoutResult(status -> assertThat(doses.findById(f.doseId()).orElseThrow().getStatus()).isEqualTo("Pending"));
        tx.executeWithoutResult(status -> scheduler.markMissedDosesAt(due.plusDays(1).toLocalDate().atStartOfDay()));
        tx.executeWithoutResult(status -> assertThat(doses.findById(f.doseId()).orElseThrow().getStatus()).isEqualTo("Missed"));
    }

    @Test
    void failureToSaveNotificationRollsBackTheReminderSlot() {
        var tx = new TransactionTemplate(transactionManager);
        Fixture f = tx.execute(status -> seed());
        doThrow(new IllegalStateException("Notification storage unavailable")).when(notifications).save(any());
        assertThatThrownBy(() -> tx.executeWithoutResult(status -> scheduler.sendMedicationRemindersAt(due)))
                .isInstanceOf(IllegalStateException.class);
        tx.executeWithoutResult(status -> assertThat(doses.findById(f.doseId()).orElseThrow().getReminderSlot()).isZero());
    }

    @Test
    void simultaneousReminderWorkersDeliverTheSameSlotOnlyOnce() throws Exception {
        var tx = new TransactionTemplate(transactionManager);
        Fixture f = tx.execute(status -> seed());
        var firstSaved = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        doAnswer(invocation -> {
            Notification n = invocation.getArgument(0);
            entities.persist(n);
            if (n.getReferenceId().equals(f.doseId())) {
                firstSaved.countDown();
                if (!release.await(10, TimeUnit.SECONDS)) throw new AssertionError("Reminder latch timed out");
            }
            return n;
        }).when(notifications).save(any());
        var executor = Executors.newFixedThreadPool(2);
        try {
            var first = executor.submit(() -> tx.executeWithoutResult(status -> scheduler.sendMedicationRemindersAt(due)));
            assertThat(firstSaved.await(5, TimeUnit.SECONDS)).isTrue();
            var second = executor.submit(() -> tx.executeWithoutResult(status -> scheduler.sendMedicationRemindersAt(due)));
            assertThatThrownBy(() -> second.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(java.util.concurrent.TimeoutException.class);
            release.countDown();
            first.get(10, TimeUnit.SECONDS);
            second.get(10, TimeUnit.SECONDS);
            tx.executeWithoutResult(status -> {
                assertThat(doses.findById(f.doseId()).orElseThrow().getReminderSlot()).isEqualTo(1);
                assertThat(reminderCount(f)).isEqualTo(1);
            });
        } finally {
            release.countDown();
            executor.shutdownNow();
        }
    }

    private long reminderCount(Fixture f) {
        return entities.createQuery("SELECT COUNT(n) FROM Notification n WHERE n.referenceId = :id AND n.notificationType = 'MEDICATION_REMINDER'", Long.class)
                .setParameter("id", f.doseId()).getSingleResult();
    }

    private Fixture seed() {
        int id = ++sequence;
        User patientUser = user("09310" + String.format("%05d", id), UserRole.ELDERLY);
        User doctorUser = user("09320" + String.format("%05d", id), UserRole.DOCTOR);
        Doctor doctor = new Doctor();
        doctor.setUser(doctorUser); doctor.setSpecialty("Geriatrics"); doctor.setLicenseNumber("TIMING-" + id);
        doctor.setQualification("MD"); doctor.setYearsOfExperience(1); doctor.setRoom("101");
        entities.persist(doctor);
        Patient patient = Patient.builder().userId(patientUser.getUserId()).responsibleDoctorId(doctor.getDoctorId())
                .patientCode("TIMING-" + id).dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entities.persist(patient);
        Prescription rx = Prescription.builder().patient(patient).doctorId(doctor.getDoctorId()).status("Active")
                .startDate(due.toLocalDate()).endDate(due.toLocalDate().plusDays(6)).build();
        entities.persist(rx);
        PrescriptionItem item = PrescriptionItem.builder().prescription(rx).medicineName("Test medicine").dosage("1")
                .unit("Viên").frequencyPerDay(1).scheduleTimes("08:00").durationDays(7).build();
        entities.persist(item);
        MedicationDose dose = MedicationDose.builder().prescriptionItem(item).patient(patient).scheduledAt(due).status("Pending").build();
        entities.persist(dose);
        entities.flush();
        return new Fixture(rx.getPrescriptionId(), dose.getDoseId(), patientUser.getUserId(), doctorUser.getUserId());
    }

    private User user(String phone, UserRole role) {
        User user = new User();
        user.setFullName("Medication test"); user.setPhone(phone); user.setCccd("00" + phone);
        user.setPasswordHash("unused-test-hash"); user.setRole(role); user.setStatus(UserStatus.Active);
        entities.persist(user);
        return user;
    }

    private record Fixture(int rxId, long doseId, int patientUserId, int doctorUserId) {}
}
