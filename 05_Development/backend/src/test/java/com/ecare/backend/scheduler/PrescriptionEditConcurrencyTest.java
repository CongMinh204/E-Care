package com.ecare.backend.scheduler;

import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.entity.*;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.service.AuditLogService;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.MedicationDoseService;
import com.ecare.backend.service.PrescriptionService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:prescription-edit-race;MODE=MSSQLServer;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop", "ecare.serial.enabled=false"
})
@DirtiesContext
class PrescriptionEditConcurrencyTest {
    @Autowired private EntityManager entities;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private PrescriptionService prescriptions;
    @Autowired private MedicationDoseService medicationDoses;
    @Autowired private MedicationScheduler scheduler;
    @MockitoSpyBean private MedicationDoseRepository doses;
    @MockitoBean private AuditLogService audit;

    @ParameterizedTest
    @ValueSource(strings = {"Taken", "Missed"})
    void aDoseTransitionAndStartDateEditSerializeBeforeTheEligibilityCheck(String finalStatus) throws Exception {
        var tx = new TransactionTemplate(transactionManager);
        var fixture = tx.execute(status -> seed(finalStatus));
        var transitioned = new CountDownLatch(1);
        var releaseTransition = new CountDownLatch(1);
        var updateStarted = new CountDownLatch(1);
        var eligibilityRead = new CountDownLatch(1);
        doAnswer(invocation -> {
            // Keep the real database read, adding only an observable latch at this boundary.
            boolean result = entities.createQuery("""
                            select count(d) from MedicationDose d
                            where d.prescriptionItem.prescription.prescriptionId = :id and d.status in :statuses
                            """, Long.class).setParameter("id", fixture.rxId())
                    .setParameter("statuses", invocation.getArgument(1)).getSingleResult() > 0;
            eligibilityRead.countDown();
            return result;
        }).when(doses).existsByPrescriptionItemPrescriptionPrescriptionIdAndStatusIn(eq(fixture.rxId()), anyList());
        var executor = Executors.newFixedThreadPool(2);
        try {
            var transition = executor.submit(() -> tx.executeWithoutResult(status -> {
                if (finalStatus.equals("Taken")) {
                    medicationDoses.confirmDose(new CurrentActor(fixture.patientUserId(), "Elderly", "test"), fixture.doseId());
                } else scheduler.markMissedDosesAt(LocalDateTime.now());
                entities.flush();
                transitioned.countDown();
                await(releaseTransition);
            }));
            assertThat(transitioned.await(5, TimeUnit.SECONDS)).isTrue();
            var update = executor.submit(() -> {
                updateStarted.countDown();
                try {
                    tx.executeWithoutResult(status -> prescriptions.updatePrescription(
                            new CurrentActor(fixture.doctorUserId(), "Doctor", "test"), fixture.rxId(),
                            UpdatePrescriptionRequest.builder().startDate(fixture.start().plusDays(1))
                                    .items(List.of(PrescriptionItemRequest.builder().medicineId(fixture.medicineId())
                                            .dosage("1").unit("Viên").frequencyPerDay(1).scheduleTimes("08:00")
                                            .durationDays(7).instructions("Test instructions").build())).build()));
                    return "UPDATED";
                } catch (ApiException error) {
                    return error.getErrorCode().name();
                }
            });
            assertThat(updateStarted.await(5, TimeUnit.SECONDS)).isTrue();
            // The editor must not evaluate eligibility while the transition owns the course.
            assertThat(eligibilityRead.await(500, TimeUnit.MILLISECONDS)).isFalse();
            releaseTransition.countDown();
            transition.get(10, TimeUnit.SECONDS);
            assertThat(update.get(10, TimeUnit.SECONDS)).isEqualTo("PRESCRIPTION_START_DATE_LOCKED");
            tx.executeWithoutResult(status -> {
                assertThat(entities.find(Prescription.class, fixture.rxId()).getStartDate()).isEqualTo(fixture.start());
                assertThat(entities.find(MedicationDose.class, fixture.doseId()).getStatus()).isEqualTo(finalStatus);
            });
        } finally {
            releaseTransition.countDown();
            executor.shutdownNow();
            executor.awaitTermination(10, TimeUnit.SECONDS);
        }
    }

    private void await(CountDownLatch latch) {
        try {
            if (!latch.await(10, TimeUnit.SECONDS)) throw new AssertionError("Transition latch timed out");
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new AssertionError(error);
        }
    }

    private Fixture seed(String suffix) {
        User doctorUser = user("091630000" + (suffix.equals("Taken") ? "1" : "3"), UserRole.DOCTOR);
        User patientUser = user("091630000" + (suffix.equals("Taken") ? "2" : "4"), UserRole.ELDERLY);
        Doctor doctor = new Doctor();
        doctor.setUser(doctorUser); doctor.setSpecialty("Geriatrics"); doctor.setLicenseNumber("RACE-" + suffix);
        doctor.setQualification("MD"); doctor.setYearsOfExperience(1); doctor.setRoom("101");
        entities.persist(doctor);
        Patient patient = Patient.builder().userId(patientUser.getUserId()).responsibleDoctorId(doctor.getDoctorId())
                .patientCode("RACE-" + suffix).dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entities.persist(patient);
        Appointment appointment = new Appointment();
        appointment.setPatient(patient); appointment.setDoctor(doctor); appointment.setStatus("Completed");
        appointment.setScheduledStart(LocalDateTime.now()); appointment.setScheduledEnd(LocalDateTime.now().plusMinutes(30));
        entities.persist(appointment);
        Medicine medicine = Medicine.builder().innName("Race medicine").strength("5mg").defaultUnit("Viên")
                .route("Uống").isActive(true).build();
        entities.persist(medicine);
        LocalDate start = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(3);
        Prescription rx = Prescription.builder().patient(patient).doctorId(doctor.getDoctorId())
                .appointmentId(appointment.getAppointmentId()).status("Active").startDate(start).build();
        entities.persist(rx);
        PrescriptionItem item = PrescriptionItem.builder().prescription(rx).medicineId(medicine.getMedicineId())
                .medicineName("Race medicine 5mg").dosage("1").unit("Viên").frequencyPerDay(1)
                .scheduleTimes("08:00").durationDays(7).instructions("Test instructions").build();
        entities.persist(item);
        // Historical Pending can survive older course edits; both transition paths must coordinate.
        MedicationDose dose = MedicationDose.builder().prescriptionItem(item).patient(patient)
                .scheduledAt(LocalDateTime.now().minusHours(1)).status("Pending").build();
        entities.persist(dose);
        entities.flush();
        return new Fixture(rx.getPrescriptionId(), dose.getDoseId(), doctorUser.getUserId(),
                patientUser.getUserId(), medicine.getMedicineId(), start);
    }

    private User user(String phone, UserRole role) {
        User user = new User();
        user.setFullName("Test race"); user.setPhone(phone);
        user.setCccd("00" + user.getPhone()); user.setPasswordHash("unused-test-hash");
        user.setRole(role); user.setStatus(UserStatus.Active);
        entities.persist(user);
        return user;
    }

    private record Fixture(int rxId, long doseId, int doctorUserId, int patientUserId, int medicineId, LocalDate start) {}
}
