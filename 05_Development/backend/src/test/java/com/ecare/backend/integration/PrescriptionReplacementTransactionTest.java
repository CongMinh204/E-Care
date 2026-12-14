package com.ecare.backend.integration;

import com.ecare.backend.dto.appointment.SaveExamRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.entity.*;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.DoctorAppointmentService;
import com.ecare.backend.service.MedicationDoseService;
import com.ecare.backend.service.NursingCareOrderService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:replacement-transaction;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop", "ecare.serial.enabled=false"
})
@DirtiesContext
class PrescriptionReplacementTransactionTest {
    @Autowired private EntityManager entities;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private DoctorAppointmentService appointments;
    @Autowired private MedicationDoseService medicationDoses;
    @Autowired private NursingCareOrderService nursingOrders;
    private static final AtomicInteger sequence = new AtomicInteger();

    @Test
    void unresolvedLegacyFailureRollsBackReplacementStopAndItsSuccessAudit() {
        var tx = new TransactionTemplate(transactionManager);
        var fixture = tx.execute(status -> seed(true));

        assertThatThrownBy(() -> appointments.saveExam(actor(fixture), fixture.visitId(), request(fixture), "test"))
                .isInstanceOfSatisfying(ApiException.class,
                        error -> assertThat(error.getErrorCode()).isEqualTo(ErrorCode.PRESCRIPTION_MEDICINE_UNRESOLVED));

        assertRolledBack(fixture, tx);
    }

    @Test
    void outerFailureRollsBackCompletedVisitNewCourseDosesAndAllSuccessAudits() {
        var tx = new TransactionTemplate(transactionManager);
        var fixture = tx.execute(status -> seed(false));

        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
            appointments.saveExam(actor(fixture), fixture.visitId(), request(fixture), "test");
            throw new IllegalStateException("Rollback the enclosing operation");
        })).isInstanceOf(IllegalStateException.class);

        assertRolledBack(fixture, tx);
    }

    @Test
    void outerFailureRollsBackDoseConfirmationAndItsSuccessAudit() {
        var tx = new TransactionTemplate(transactionManager);
        var fixture = tx.execute(status -> seed(false));

        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
            medicationDoses.confirmDose(new CurrentActor(fixture.patientUser(), "Elderly", "test"), fixture.pendingDose());
            throw new IllegalStateException("Rollback the enclosing operation");
        })).isInstanceOf(IllegalStateException.class);

        tx.executeWithoutResult(status -> {
            assertThat(entities.find(MedicationDose.class, fixture.pendingDose()).getStatus()).isEqualTo("Pending");
            assertThat(audits(fixture.patientUser())).isZero();
        });
    }

    @Test
    void nurseConfirmationWaitsForTheSamePrescriptionLockAndRechecksTheDose() throws Exception {
        var tx = new TransactionTemplate(transactionManager);
        var fixture = tx.execute(status -> seed(false));
        var nurseFixture = tx.execute(status -> {
            User nurseUser = user(sequence.incrementAndGet() * 100, UserRole.NURSE);
            Nurse nurse = new Nurse();
            nurse.setUser(nurseUser); nurse.setLicenseNumber("NURSE-TX"); nurse.setQualification("RN");
            nurse.setSpecialty("Geriatrics"); nurse.setYearsOfExperience(3); entities.persist(nurse);
            Prescription rx = entities.find(Prescription.class, fixture.rxId());
            NursingCareOrder order = new NursingCareOrder();
            order.setPatient(rx.getPatient()); order.setDoctor(entities.find(Doctor.class, rx.getDoctorId()));
            order.setAssignedNurse(nurse); order.setOrderTitle("Medication transaction test");
            order.setOrderType("Medication"); order.setRequiresMedAdmin(true); order.setStatus("Open");
            order.setScheduledStart(LocalDateTime.now().minusHours(1));
            order.setScheduledEnd(LocalDateTime.now().plusHours(1));
            order.setCheckInTime(LocalDateTime.now().minusMinutes(10)); entities.persist(order);
            entities.find(MedicationDose.class, fixture.pendingDose()).setScheduledAt(LocalDateTime.now().minusMinutes(1));
            entities.flush();
            return new int[]{order.getId(), nurseUser.getUserId()};
        });
        var locked = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var started = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            var holder = executor.submit(() -> tx.executeWithoutResult(status -> {
                entities.find(Prescription.class, fixture.rxId(), LockModeType.PESSIMISTIC_WRITE);
                locked.countDown();
                try {
                    if (!release.await(10, TimeUnit.SECONDS)) throw new AssertionError("Lock release timed out");
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt(); throw new AssertionError(error);
                }
                entities.find(MedicationDose.class, fixture.pendingDose()).setStatus("Missed");
            }));
            assertThat(locked.await(5, TimeUnit.SECONDS)).isTrue();
            var confirmation = executor.submit(() -> {
                started.countDown();
                try {
                    nursingOrders.confirmDose(nurseFixture[0], fixture.pendingDose(),
                            new CurrentActor(nurseFixture[1], "Nurse", "test"));
                    return "CONFIRMED";
                } catch (ApiException error) {
                    return error.getErrorCode().name();
                }
            });
            assertThat(started.await(5, TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(() -> confirmation.get(500, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            release.countDown();
            holder.get(10, TimeUnit.SECONDS);
            assertThat(confirmation.get(10, TimeUnit.SECONDS)).isEqualTo("INVALID_TASK_STATE");
            tx.executeWithoutResult(status -> assertThat(entities.find(MedicationDose.class, fixture.pendingDose()).getStatus()).isEqualTo("Missed"));
        } finally {
            release.countDown(); executor.shutdownNow(); executor.awaitTermination(10, TimeUnit.SECONDS);
        }
    }

    private void assertRolledBack(Fixture fixture, TransactionTemplate tx) {
        tx.executeWithoutResult(status -> {
            assertThat(entities.find(Prescription.class, fixture.rxId()).getStatus()).isEqualTo("Active");
            assertThat(entities.find(Appointment.class, fixture.visitId()).getStatus()).isEqualTo("Booked");
            assertThat(entities.find(MedicationDose.class, fixture.pendingDose())).isNotNull();
            assertThat(entities.createQuery("select count(p) from Prescription p where p.appointmentId=:visit", Long.class)
                    .setParameter("visit", fixture.visitId()).getSingleResult()).isZero();
            assertThat(audits(fixture.doctorUser())).isZero();
        });
    }

    private long audits(int actorId) {
        return entities.createQuery("select count(a) from AuditLog a where a.actorUserId=:actor", Long.class)
                .setParameter("actor", actorId).getSingleResult();
    }

    private AuthenticatedUser actor(Fixture fixture) {
        return new AuthenticatedUser(fixture.doctorUser(), "Transaction doctor", UserRole.DOCTOR);
    }

    private SaveExamRequest request(Fixture fixture) {
        var item = PrescriptionItemRequest.builder().medicineId(fixture.medicineId()).dosage("1").unit("Viên")
                .frequencyPerDay(1).scheduleTimes("08:00").durationDays(3).instructions("Test instructions").build();
        return new SaveExamRequest("Symptoms", null, "Findings", "Diagnosis", "Conclusion", "Advice",
                null, false, true, List.of(item));
    }

    private Fixture seed(boolean legacy) {
        int number = sequence.incrementAndGet();
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        User doctorUser = user(number * 2, UserRole.DOCTOR);
        User patientUser = user(number * 2 + 1, UserRole.ELDERLY);
        Doctor doctor = new Doctor();
        doctor.setUser(doctorUser); doctor.setSpecialty("Geriatrics"); doctor.setLicenseNumber("TX-" + number);
        doctor.setQualification("MD"); doctor.setYearsOfExperience(5); doctor.setRoom("101");
        entities.persist(doctor);
        Patient patient = Patient.builder().userId(patientUser.getUserId()).responsibleDoctorId(doctor.getDoctorId())
                .patientCode("TX-" + number).dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entities.persist(patient);
        Appointment previous = visit(patient, doctor, today.minusDays(1), "Completed");
        Appointment current = visit(patient, doctor, today, "Booked");
        Medicine medicine = Medicine.builder().innName("Transaction medicine").strength("5mg").defaultUnit("Viên")
                .route("Uống").isActive(true).build();
        entities.persist(medicine);
        Prescription rx = course(patient, doctor, previous, today);
        PrescriptionItem item = item(rx, medicine.getMedicineId());
        MedicationDose dose = MedicationDose.builder().prescriptionItem(item).patient(patient)
                .scheduledAt(LocalDateTime.now().plusDays(1)).status("Pending").build();
        entities.persist(dose);
        if (legacy) item(course(patient, doctor, previous, today), null);
        entities.flush();
        return new Fixture(current.getAppointmentId(), rx.getPrescriptionId(), dose.getDoseId(),
                doctorUser.getUserId(), patientUser.getUserId(), medicine.getMedicineId());
    }

    private User user(int number, UserRole role) {
        User user = new User();
        user.setFullName("Transaction fixture " + number); user.setPhone(String.format("098%07d", number));
        user.setCccd(String.format("999%09d", number)); user.setRole(role); user.setStatus(UserStatus.Active);
        user.setPasswordHash("unused-test-hash"); entities.persist(user);
        return user;
    }

    private Appointment visit(Patient patient, Doctor doctor, LocalDate day, String status) {
        Appointment visit = new Appointment();
        visit.setPatient(patient); visit.setDoctor(doctor); visit.setScheduledStart(day.atTime(7, 0));
        visit.setScheduledEnd(day.atTime(7, 30)); visit.setStatus(status);
        visit.setCheckInTime(day.atTime(7, 0)); visit.setExamStartedAt(day.atTime(7, 5));
        entities.persist(visit);
        return visit;
    }

    private Prescription course(Patient patient, Doctor doctor, Appointment visit, LocalDate start) {
        Prescription rx = Prescription.builder().patient(patient).doctorId(doctor.getDoctorId())
                .appointmentId(visit.getAppointmentId()).diagnosis("Diagnosis").startDate(start)
                .endDate(start.plusDays(2)).status("Active").build();
        entities.persist(rx);
        return rx;
    }

    private PrescriptionItem item(Prescription rx, Integer medicineId) {
        PrescriptionItem item = PrescriptionItem.builder().prescription(rx).medicineId(medicineId)
                .medicineName(medicineId == null ? "Unresolved legacy" : "Transaction medicine 5mg")
                .dosage("1").unit("Viên").frequencyPerDay(1).scheduleTimes("08:00")
                .durationDays(3).instructions("Test instructions").build();
        entities.persist(item);
        return item;
    }

    private record Fixture(int visitId, int rxId, long pendingDose, int doctorUser, int patientUser, int medicineId) {}
}
