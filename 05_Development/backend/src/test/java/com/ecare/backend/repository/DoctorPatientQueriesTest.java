package com.ecare.backend.repository;

import com.ecare.backend.dto.patient.DoctorPatientSummaryResponse;
import com.ecare.backend.entity.*;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.service.AuditLogService;
import com.ecare.backend.service.AuditPatientResolver;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.DoctorPatientService;
import com.ecare.backend.service.DoctorPatientAlertService;
import com.ecare.backend.service.PatientAccessService;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest(showSql = false, properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:doctor-patients;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.generate_statistics=true"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({DoctorPatientService.class, DoctorPatientAlertService.class, PatientAccessService.class, AuditLogService.class, AuditPatientResolver.class,
        DoctorPatientQueriesTest.FixedTime.class})
class DoctorPatientQueriesTest {
    @TestConfiguration
    static class FixedTime {
        @Bean
        Clock clinicClock() {
            // 00:30 on December 12 in Vietnam, still December 11 in UTC.
            return Clock.fixed(Instant.parse("2026-12-11T17:30:00Z"), ZoneOffset.UTC);
        }
    }

    @Autowired private TestEntityManager entityManager;
    @Autowired private DoctorPatientService service;
    @Autowired private DoctorPatientAlertService alertService;
    @Autowired private AlertRepository alertRepository;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private PlatformTransactionManager transactionManager;
    private int nextPhone = 1000000;

    @AfterEach
    void cleanAudit() {
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transaction.executeWithoutResult(status -> auditLogRepository.deleteAllInBatch());
    }

    @Test
    void assignedPatientsIncludeInactiveAndNeverExaminedWithoutMedicalRecord() {
        Doctor doctor = doctor();
        Patient inactive = patient(doctor, "P001", "Inactive");
        patient(doctor, "P002", "Active");
        patient(doctor(), "OTHER", "Active");
        patient(null, "UNASSIGNED", "Inactive");
        flush();

        var result = service.list(actor(doctor));

        assertThat(result).extracting(p -> p.patientCode()).containsExactly("P001", "P002");
        var row = result.getFirst();
        assertThat(row.patientId()).isEqualTo(inactive.getPatientId());
        assertThat(row.age()).isEqualTo(76);
        assertThat(row.gender()).isEqualTo("Other");
        assertThat(row.phone()).isNotBlank();
        assertThat(row.activeConditions()).isEmpty();
        assertThat(row.lastCompletedAt()).isNull();
        assertThat(row.nextBookedAt()).isNull();
        assertThat(row.hasBookedToday()).isFalse();
        assertThat(row.hasCriticalAlert()).isFalse();
        assertThat(row.hasWarningAlert()).isFalse();
        assertThat(auditLogRepository.findAll()).anySatisfy(log -> {
            assertThat(log.getActionType()).isEqualTo("VIEW_PATIENT_LIST");
            assertThat(log.getActorUserId()).isEqualTo(doctor.getUser().getUserId());
        });
    }

    @Test
    void summariesKeepActiveConditionsAndLatestCompletedHistoryWithoutDuplicateRows() {
        Doctor doctor = doctor();
        Doctor otherDoctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        MedicalRecord record = entityManager.persist(MedicalRecord.builder().patient(patient).build());
        condition(record, "Z condition", "Active");
        condition(record, "A condition", "Active");
        condition(record, "Resolved condition", "Resolved");
        appointment(patient, doctor, "2026-12-01T09:00:00", "Completed");
        appointment(patient, otherDoctor, "2026-12-10T09:00:00", "Completed");
        appointment(patient, doctor, "2026-12-11T09:00:00", "Cancelled");
        appointment(patient, doctor, "2026-12-11T10:00:00", "NoShow");
        alert(patient, "CRITICAL", "OPEN");
        alert(patient, "WARNING", "ACKNOWLEDGED");
        flush();

        var result = service.list(actor(doctor));

        assertThat(result).hasSize(1);
        assertThat(result.getFirst().activeConditions()).containsExactly("A condition", "Z condition");
        assertThat(result.getFirst().lastCompletedAt()).isEqualTo(LocalDateTime.parse("2026-12-10T09:00:00"));
        assertThat(result.getFirst().hasCriticalAlert()).isFalse();
        assertThat(result.getFirst().hasWarningAlert()).isFalse();
    }

    @Test
    void todayUsesVietnamTimeAndUpcomingAppointmentsBelongToTheLoggedInDoctor() {
        Doctor doctor = doctor();
        Doctor otherDoctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        appointment(patient, doctor, "2026-12-11T23:59:00", "Booked");
        appointment(patient, doctor, "2026-12-12T00:10:00", "Booked");
        appointment(patient, otherDoctor, "2026-12-12T00:35:00", "Booked");
        appointment(patient, doctor, "2026-12-12T00:40:00", "Cancelled");
        appointment(patient, doctor, "2026-12-12T00:45:00", "Booked");
        appointment(patient, doctor, "2026-12-13T00:00:00", "Booked");
        flush();

        var result = service.list(actor(doctor)).getFirst();

        assertThat(result.hasBookedToday()).isTrue();
        assertThat(result.nextBookedAt()).isEqualTo(LocalDateTime.parse("2026-12-12T00:45:00"));
        assertThat(result.lastCompletedAt()).isNull();
    }

    @Test
    void anotherDoctorsBookingAndTomorrowsBookingDoNotCountAsToday() {
        Doctor doctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        appointment(patient, doctor(), "2026-12-12T09:00:00", "Booked");
        appointment(patient, doctor, "2026-12-13T00:00:00", "Booked");
        flush();

        var result = service.list(actor(doctor)).getFirst();

        assertThat(result.hasBookedToday()).isFalse();
        assertThat(result.nextBookedAt()).isEqualTo(LocalDateTime.parse("2026-12-13T00:00:00"));
    }

    @Test
    void patientListIgnoresAlertFlagsEvenForUnresolvedAlerts() {
        Doctor doctor = doctor();
        Patient resolvedOnly = patient(doctor, "P001", "Active");
        Patient warningOnly = patient(doctor, "P002", "Active");
        alert(resolvedOnly, "CRITICAL", "RESOLVED");
        alert(resolvedOnly, "WARNING", "RESOLVED");
        alert(warningOnly, "WARNING", "ACKNOWLEDGED");
        alert(patient(doctor(), "OTHER", "Active"), "CRITICAL", "OPEN");
        flush();

        var result = service.list(actor(doctor));

        assertThat(result.getFirst().hasCriticalAlert()).isFalse();
        assertThat(result.getFirst().hasWarningAlert()).isFalse();
        assertThat(result.get(1).hasCriticalAlert()).isFalse();
        assertThat(result.get(1).hasWarningAlert()).isFalse();
    }

    @Test
    void patientsAreScopedBeforeClinicalQueriesAndEmptyListIsSuccessful() {
        Doctor doctor = doctor();
        flush();

        assertThat(service.list(actor(doctor))).isEmpty();
        assertThatThrownBy(() -> service.list(new CurrentActor(doctor.getUser().getUserId(), "Staff", "127.0.0.1")))
                .isInstanceOf(ApiException.class).extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void batchQueryCountDoesNotGrowWithTheNumberOfPatients() {
        Doctor doctor = doctor();
        patient(doctor, "P000", "Active");
        flush();
        var statistics = entityManager.getEntityManager().getEntityManagerFactory()
                .unwrap(SessionFactory.class).getStatistics();
        // First view writes the audit entry; repeat views within a few minutes only check it (BR-21),
        // so both measured calls below are repeat views.
        service.list(actor(doctor));
        statistics.clear();
        assertThat(service.list(actor(doctor))).hasSize(1);
        long onePatient = statistics.getPrepareStatementCount();
        for (int i = 1; i <= 20; i++) {
            Patient patient = patient(doctor, "P" + i, "Active");
            var record = entityManager.persist(MedicalRecord.builder().patient(patient).build());
            condition(record, "Condition " + i, "Active");
            appointment(patient, doctor, "2026-12-01T09:00:00", "Completed");
            alert(patient, "WARNING", "OPEN");
        }
        flush();
        statistics.clear();

        List<DoctorPatientSummaryResponse> result = service.list(actor(doctor));

        assertThat(result).hasSize(21);
        assertThat(statistics.getPrepareStatementCount()).isEqualTo(onePatient).isLessThanOrEqualTo(7);
    }

    @Test
    void popupReadsOnlyThisPatientsUnresolvedAlertsWithCriticalFirst() {
        Doctor doctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        Patient otherPatient = patient(doctor, "P002", "Active");
        Alert warning = alert(patient, "WARNING", "ACKNOWLEDGED");
        Alert critical = alert(patient, "CRITICAL", "OPEN");
        Alert resolved = alert(patient, "CRITICAL", "RESOLVED");
        alert(otherPatient, "CRITICAL", "OPEN");
        flush();

        var alerts = alertService.list(actor(doctor), patient.getPatientId());

        assertThat(alerts).extracting(a -> a.alertId()).containsExactly(critical.getId(), warning.getId());
        assertThat(alerts).allSatisfy(a -> assertThat(a.patientId()).isEqualTo(patient.getPatientId()));
        assertThat(alertService.get(actor(doctor), patient.getPatientId(), resolved.getId()).state())
                .isEqualTo("RESOLVED");
    }

    @Test
    void acknowledgeKeepsWarningVisibleUntilResolvedAndRecordsActorsAndTrimmedNote() {
        Doctor doctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        Alert warning = alert(patient, "WARNING", "OPEN");
        flush();

        assertThat(alertService.acknowledge(actor(doctor), patient.getPatientId(), warning.getId()).state())
                .isEqualTo("ACKNOWLEDGED");
        assertThat(service.list(actor(doctor)).getFirst().hasWarningAlert()).isFalse();
        assertThat(alertService.resolve(actor(doctor), patient.getPatientId(), warning.getId(), "  Followed up  ")
                .resolutionNote()).isEqualTo("Followed up");

        assertThat(alertService.list(actor(doctor), patient.getPatientId())).isEmpty();
        assertThat(service.list(actor(doctor)).getFirst().hasWarningAlert()).isFalse();
        var stored = alertRepository.findById(warning.getId()).orElseThrow();
        assertThat(stored.getAcknowledgedBy().getUserId()).isEqualTo(doctor.getUser().getUserId());
        assertThat(stored.getResolvedBy().getUserId()).isEqualTo(doctor.getUser().getUserId());
        assertThat(stored.getOccurrenceCount()).isEqualTo(999);
        assertThat(auditLogRepository.findAll()).extracting(log -> log.getActionType())
                .contains("ACKNOWLEDGE_ALERT", "RESOLVE_ALERT");
    }

    @Test
    void resolvedAndAcknowledgedTransitionsCannotBeRepeatedOrOverwriteExistingResolution() {
        Doctor doctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        Alert alert = alert(patient, "CRITICAL", "OPEN");
        flush();
        alertService.acknowledge(actor(doctor), patient.getPatientId(), alert.getId());
        assertThatThrownBy(() -> alertService.acknowledge(actor(doctor), patient.getPatientId(), alert.getId()))
                .isInstanceOf(ApiException.class).extracting("errorCode").isEqualTo(ErrorCode.CONFLICT);
        alertService.resolve(actor(doctor), patient.getPatientId(), alert.getId(), "Original resolution");

        assertThatThrownBy(() -> alertService.resolve(actor(doctor), patient.getPatientId(), alert.getId(), "Overwrite"))
                .isInstanceOf(ApiException.class).extracting("errorCode").isEqualTo(ErrorCode.CONFLICT);

        assertThat(alertRepository.findById(alert.getId()).orElseThrow().getResolutionNote())
                .isEqualTo("Original resolution");
    }

    @Test
    void openAlertCanBeResolvedWithoutInventingAnAcknowledgementOrNote() {
        Doctor doctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        Alert alert = alert(patient, "CRITICAL", "OPEN");
        flush();

        var response = alertService.resolve(actor(doctor), patient.getPatientId(), alert.getId(), null);

        assertThat(response.state()).isEqualTo("RESOLVED");
        assertThat(response.resolutionNote()).isNull();
        assertThat(alertRepository.findById(alert.getId()).orElseThrow().getAcknowledgedBy()).isNull();
    }

    @Test
    void alertIdMustBelongToTheRequestedPatientEvenWhenBothHaveTheSameDoctor() {
        Doctor doctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        Alert otherAlert = alert(patient(doctor, "P002", "Active"), "CRITICAL", "OPEN");
        flush();

        assertThatThrownBy(() -> alertService.get(actor(doctor), patient.getPatientId(), otherAlert.getId()))
                .isInstanceOf(ApiException.class).extracting("errorCode").isEqualTo(ErrorCode.ALERT_NOT_FOUND);
        assertThatThrownBy(() -> alertService.resolve(actor(doctor), patient.getPatientId(), otherAlert.getId(), null))
                .isInstanceOf(ApiException.class).extracting("errorCode").isEqualTo(ErrorCode.ALERT_NOT_FOUND);
        assertThat(alertRepository.findById(otherAlert.getId()).orElseThrow().getState()).isEqualTo("OPEN");
    }

    @Test
    void otherDoctorsAndStaffCannotReadOrChangePatientAlerts() {
        Doctor doctor = doctor();
        Doctor otherDoctor = doctor();
        Patient patient = patient(doctor, "P001", "Active");
        Alert alert = alert(patient, "CRITICAL", "OPEN");
        flush();

        assertThatThrownBy(() -> alertService.list(actor(otherDoctor), patient.getPatientId()))
                .isInstanceOf(ApiException.class).extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);
        assertThatThrownBy(() -> alertService.acknowledge(actor(otherDoctor), patient.getPatientId(), alert.getId()))
                .isInstanceOf(ApiException.class).extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);
        assertThatThrownBy(() -> alertService.get(
                new CurrentActor(doctor.getUser().getUserId(), "Staff", "127.0.0.1"), patient.getPatientId(), alert.getId()))
                .isInstanceOf(ApiException.class).extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);
        assertThat(alertRepository.findById(alert.getId()).orElseThrow().getState()).isEqualTo("OPEN");
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DirtiesContext(methodMode = DirtiesContext.MethodMode.AFTER_METHOD)
    void successfulMutationAuditRollsBackWithTheAlertChange() {
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        long[] ids = transaction.execute(status -> {
            Doctor doctor = doctor();
            Patient patient = patient(doctor, "ROLLBACK", "Active");
            Alert alert = alert(patient, "CRITICAL", "OPEN");
            entityManager.flush();
            return new long[]{doctor.getUser().getUserId(), patient.getPatientId(), alert.getId()};
        });
        CurrentActor actor = new CurrentActor((int) ids[0], "Doctor", "127.0.0.1");
        for (String action : List.of("acknowledge", "resolve")) {
            assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
                if ("acknowledge".equals(action)) {
                    alertService.acknowledge(actor, (int) ids[1], ids[2]);
                } else {
                    alertService.resolve(actor, (int) ids[1], ids[2], "Must roll back");
                }
                throw new IllegalStateException("Forced rollback after successful mutation");
            })).isInstanceOf(IllegalStateException.class);
            transaction.executeWithoutResult(status -> {
                assertThat(alertRepository.findById(ids[2]).orElseThrow().getState()).isEqualTo("OPEN");
                assertThat(auditLogRepository.findAll())
                        .filteredOn(log -> List.of("ACKNOWLEDGE_ALERT", "RESOLVE_ALERT").contains(log.getActionType()))
                        .isEmpty();
            });
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"acknowledge", "resolve"})
    void reassignmentAfterAuthorizationPreventsStaleDoctorWrites(String action) {
        Doctor doctor = doctor();
        Doctor nextDoctor = doctor();
        Patient patient = patient(doctor, "REASSIGNED", "Active");
        Alert first = alert(patient, "CRITICAL", "OPEN");
        entityManager.flush();
        // Keep the authorized Patient snapshot while its database assignment changes.
        entityManager.getEntityManager().createQuery("""
                update Patient p set p.responsibleDoctorId = :doctorId where p.patientId = :patientId
                """).setParameter("doctorId", nextDoctor.getDoctorId())
                .setParameter("patientId", patient.getPatientId()).executeUpdate();

        assertThatThrownBy(() -> {
            if ("acknowledge".equals(action)) {
                alertService.acknowledge(actor(doctor), patient.getPatientId(), first.getId());
            } else {
                alertService.resolve(actor(doctor), patient.getPatientId(), first.getId(), "Stale");
            }
        })
                .isInstanceOfSatisfying(ApiException.class,
                        error -> assertThat(error.getErrorCode()).isEqualTo(ErrorCode.CONFLICT));
        entityManager.clear();
        assertThat(alertRepository.findById(first.getId()).orElseThrow().getState()).isEqualTo("OPEN");
        assertThat(auditLogRepository.findAll()).isEmpty();
    }

    private void flush() {
        entityManager.flush();
        entityManager.clear();
    }

    private User user(UserRole role) {
        User user = new User();
        user.setFullName("Test " + nextPhone);
        user.setPhone("090" + nextPhone++);
        user.setCccd("00" + user.getPhone());
        user.setPasswordHash("unused-test-hash");
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        return entityManager.persist(user);
    }

    private Doctor doctor() {
        Doctor doctor = new Doctor();
        doctor.setUser(user(UserRole.DOCTOR));
        doctor.setSpecialty("Geriatrics");
        doctor.setLicenseNumber("LIC-" + nextPhone++);
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(5);
        doctor.setRoom("101");
        return entityManager.persist(doctor);
    }

    private Patient patient(Doctor doctor, String code, String status) {
        return entityManager.persist(Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(doctor == null ? null : doctor.getDoctorId()).patientCode(code)
                .dateOfBirth(LocalDate.of(1950, 12, 12)).gender("Other").status(status).build());
    }

    private void condition(MedicalRecord record, String name, String status) {
        entityManager.persist(ChronicCondition.builder().medicalRecord(record).conditionName(name)
                .status(status).build());
    }

    private void appointment(Patient patient, Doctor doctor, String start, String status) {
        Appointment appointment = new Appointment();
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setScheduledStart(LocalDateTime.parse(start));
        appointment.setScheduledEnd(appointment.getScheduledStart().plusMinutes(30));
        appointment.setStatus(status);
        entityManager.persist(appointment);
    }

    private Alert alert(Patient patient, String severity, String state) {
        Alert alert = new Alert();
        alert.setPatient(patient);
        alert.setAlertType("VITAL_SIGN");
        alert.setSeverity(severity);
        alert.setState(state);
        alert.setTitle("Test alert");
        alert.setOccurrenceCount(999);
        alert.setTriggeredAt(LocalDateTime.of(2026, 12, 11, 8, 0));
        return entityManager.persist(alert);
    }

    private CurrentActor actor(Doctor doctor) {
        return new CurrentActor(doctor.getUser().getUserId(), "Doctor", "127.0.0.1");
    }
}
