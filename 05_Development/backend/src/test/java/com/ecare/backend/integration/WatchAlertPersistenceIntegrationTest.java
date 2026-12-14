package com.ecare.backend.integration;

import com.ecare.backend.dto.live.LiveVitals;
import com.ecare.backend.entity.*;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.LiveStore;
import com.ecare.backend.service.WatchIngestionService;
import com.ecare.backend.service.WatchService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/** Integration coverage for develop's asynchronous database-backed watch flow. */
@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:watch-alert-persistence;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "ecare.serial.enabled=false",
        "ecare.serial.device-uid=TEST-WATCH"
})
@DirtiesContext
class WatchAlertPersistenceIntegrationTest {
    private static final AtomicInteger PHONES = new AtomicInteger(8_000_000);
    @Autowired private EntityManager entityManager;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private AlertRepository alerts;
    @Autowired private VitalReadingRepository readings;
    @Autowired private DeviceRepository devices;
    @Autowired private LiveStore store;
    @Autowired private WatchIngestionService ingestion;
    @Autowired private WatchService watch;
    private Integer patientId;
    private Integer doctorUserId;

    @BeforeEach
    void setUp() throws Exception {
        drainWriter(store);
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            alerts.deleteAll();
            readings.deleteAll();
            devices.deleteAll();
            Doctor doctor = new Doctor();
            doctor.setUser(user(UserRole.DOCTOR));
            doctor.setSpecialty("Geriatrics");
            doctor.setLicenseNumber("WATCH-" + doctor.getUser().getUserId());
            doctor.setQualification("MD");
            doctor.setYearsOfExperience(5);
            doctor.setRoom("101");
            entityManager.persist(doctor);
            doctorUserId = doctor.getUser().getUserId();
            Patient patient = Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                    .patientCode("WATCH-" + doctorUserId).responsibleDoctorId(doctor.getDoctorId())
                    .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
            entityManager.persist(patient);
            patientId = patient.getPatientId();
            Device device = new Device();
            device.setDeviceUid("TEST-WATCH");
            device.setPatient(patient);
            device.setStatus("Active");
            device.setAssignedAt(LocalDateTime.now());
            entityManager.persist(device);
        });
        ReflectionTestUtils.setField(store, "latestVitals", null);
        ReflectionTestUtils.setField(store, "lastRecentDbPersistAt", 0L);
        for (String field : new String[]{"hrLowCount", "hrHighCount", "spo2LowCount"}) {
            ReflectionTestUtils.setField(store, field, 0);
        }
    }

    @AfterEach
    void finishPendingWrites() throws Exception {
        drainWriter(store);
    }

    @Test
    void validReadingsPersistEveryTwoSecondsAndRemainAvailableAfterRestart() throws Exception {
        long now = System.currentTimeMillis();
        ingestion.onData(sample(now, 72, 97, true));
        ingestion.onData(sample(now + 1_000, 80, 98, true));
        ingestion.onData(sample(now + 2_000, 75, 96, true));
        ingestion.onData(sample(now + 4_000, 0, 0, false));
        drainWriter(store);

        assertThat(readings.findAll()).hasSize(2).allSatisfy(reading -> {
            assertThat(reading.getPatient().getPatientId()).isEqualTo(patientId);
            assertThat(reading.getDevice().getId()).isNotNull();
        });
        LiveStore restarted = new LiveStore(readings, devices, alerts, "TEST-WATCH");
        try {
            assertThat(restarted.history()).extracting(LiveStore.Sample::bpm).containsExactly(72, 75);
            assertThat(watch.history(actor(), "hr").points()).hasSize(2);
        } finally {
            ReflectionTestUtils.invokeMethod(restarted, "shutdownExecutor");
        }
    }

    @Test
    void sixthHighReadingCreatesOneCriticalAlertAndRepeatedSignalsReuseIt() throws Exception {
        long now = System.currentTimeMillis();
        for (int index = 0; index < 5; index++) ingestion.onData(sample(now + index * 300L, 110, 97, true));
        drainWriter(store);
        assertThat(alerts.findAll()).isEmpty();
        for (int index = 5; index < 10; index++) ingestion.onData(sample(now + index * 300L, 110, 97, true));
        drainWriter(store);

        assertThat(alerts.findAll()).singleElement().satisfies(alert -> {
            assertThat(alert.getAlertType()).isEqualTo("HEART_RATE_HIGH");
            assertThat(alert.getSeverity()).isEqualTo("CRITICAL");
            assertThat(alert.getState()).isEqualTo("OPEN");
        });
        assertThat(watch.alerts(actor())).hasSize(1);
        assertThat(watch.dashboard(actor()).openAlertCount()).isEqualTo(1);
    }

    @Test
    void sosOffResolvesTheOpenSosAsInDevelop() throws Exception {
        ingestion.onEvent("SOS_ON");
        drainWriter(store);
        assertThat(alerts.findAll()).singleElement().extracting(Alert::getState).isEqualTo("OPEN");
        ingestion.onEvent("SOS_OFF");
        drainWriter(store);
        assertThat(alerts.findAll()).singleElement().extracting(Alert::getState).isEqualTo("RESOLVED");
    }

    @Test
    void doctorCanAcknowledgeAndResolvePersistedWatchAlerts() throws Exception {
        ingestion.onEvent("SOS_ON");
        drainWriter(store);
        long id = alerts.findAll().getFirst().getId();
        watch.acknowledge(actor(), id);
        assertThat(alerts.findById(id).orElseThrow().getState()).isEqualTo("ACKNOWLEDGED");
        watch.resolve(actor(), id, "Checked the patient");
        assertThat(alerts.findById(id).orElseThrow()).satisfies(alert -> {
            assertThat(alert.getState()).isEqualTo("RESOLVED");
            assertThat(alert.getResolutionNote()).isEqualTo("Checked the patient");
        });
    }

    private CurrentActor actor() {
        return new CurrentActor(doctorUserId, "Doctor", "127.0.0.1");
    }

    private User user(UserRole role) {
        User user = new User();
        user.setFullName("Watch integration fixture");
        user.setPhone("09" + PHONES.incrementAndGet());
        user.setCccd("00" + user.getPhone());
        user.setPasswordHash("unused-test-hash");
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        entityManager.persist(user);
        return user;
    }

    private static LiveVitals sample(long time, int bpm, int spo2, boolean finger) {
        return new LiveVitals(0, 0, bpm, spo2, finger, false, false, false, false, 0, time);
    }

    private static void drainWriter(LiveStore target) throws Exception {
        ExecutorService writer = (ExecutorService) ReflectionTestUtils.getField(target, "dbExecutor");
        writer.submit(() -> {}).get(10, TimeUnit.SECONDS);
    }
}
