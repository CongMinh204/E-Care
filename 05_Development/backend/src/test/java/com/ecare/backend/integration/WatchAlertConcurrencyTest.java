package com.ecare.backend.integration;

import com.ecare.backend.entity.*;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.service.LiveStore;
import com.ecare.backend.service.WatchIngestionService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest(showSql = false, properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:watch-alert-concurrency;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@DirtiesContext
class WatchAlertConcurrencyTest {
    @Autowired private EntityManager entityManager;
    @Autowired private AlertRepository alerts;
    @Autowired private DeviceRepository devices;
    @Autowired private PatientRepository patients;
    @Autowired private PlatformTransactionManager transactionManager;

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void concurrentSourcesCreateOneUnresolvedAlert(boolean differentDevices) throws Exception {
        var transaction = new TransactionTemplate(transactionManager);
        int patientId = transaction.execute(status -> {
            User user = new User();
            user.setFullName("Concurrency fixture");
            user.setPhone(differentDevices ? "0920000002" : "0920000001");
        user.setCccd("00" + user.getPhone());
            user.setPasswordHash("unused-test-hash");
            user.setRole(UserRole.ELDERLY);
            user.setStatus(UserStatus.Active);
            entityManager.persist(user);
            Patient patient = Patient.builder().userId(user.getUserId()).patientCode("LOCK-" + differentDevices)
                    .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
            entityManager.persist(patient);
            for (int index = 0; index < 2; index++) {
                Device device = new Device();
                device.setDeviceUid("LOCK-" + differentDevices + "-" + index);
                device.setPatient(patient);
                device.setStatus("Active");
                device.setAssignedAt(LocalDateTime.now());
                entityManager.persist(device);
            }
            return patient.getPatientId();
        });
        var first = new WatchIngestionService(new LiveStore(), devices, patients, alerts,
                Clock.systemUTC(), "LOCK-" + differentDevices + "-0");
        var second = new WatchIngestionService(new LiveStore(), devices, patients, alerts,
                Clock.systemUTC(), "LOCK-" + differentDevices + (differentDevices ? "-1" : "-0"));
        var barrier = new CyclicBarrier(2);
        var executor = Executors.newFixedThreadPool(2);
        try {
            var left = executor.submit(() -> {
                barrier.await(5, TimeUnit.SECONDS);
                transaction.executeWithoutResult(status -> first.onEvent("SOS_ON"));
                return null;
            });
            var right = executor.submit(() -> {
                barrier.await(5, TimeUnit.SECONDS);
                transaction.executeWithoutResult(status -> second.onEvent("SOS_ON"));
                return null;
            });
            left.get(15, TimeUnit.SECONDS);
            right.get(15, TimeUnit.SECONDS);
            transaction.executeWithoutResult(status -> {
                var saved = alerts.findUnresolvedForPatient(patientId);
                assertThat(saved).hasSize(1);
                assertThat(saved.getFirst().getOccurrenceCount()).isEqualTo(2);
                assertThat(saved.getFirst().getState()).isEqualTo("Open");
            });
        } finally {
            executor.shutdownNow();
        }
    }
}
