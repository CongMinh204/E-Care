package com.ecare.backend.integration;

import com.ecare.backend.config.JitsiProperties;
import com.ecare.backend.entity.*;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.service.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDate;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:video-room-persistence;MODE=MSSQLServer;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000",
        "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop", "ecare.serial.enabled=false",
        "ECARE_JITSI_BASE_URL=https://meet.jit.si"
})
@DirtiesContext
class VideoRoomPersistenceIntegrationTest {
    private static final AtomicInteger sequence = new AtomicInteger(8_100_000);
    @Autowired EntityManager entities;
    @Autowired TransactionTemplate tx;
    @Autowired VideoCallService service;
    @Autowired PatientAccessService access;
    @Autowired PatientRepository patients;
    @Autowired UserRepository users;
    @Autowired AuditLogService audit;
    @Autowired JitsiProperties jitsi;
    @Autowired Clock clock;
    Fixture fixture;

    record Fixture(CurrentActor doctor, int patientId) {}

    @BeforeEach void setup() { fixture = tx.execute(status -> seed()); }

    @Test void roomPersistsAcrossNewInvitationsAndANewRegistry() {
        assertNull(savedRoom(fixture.patientId()));
        var first = service.start(fixture.doctor(), fixture.patientId());
        String room = savedRoom(fixture.patientId());
        assertNotNull(room);
        assertTrue(room.matches("ecare-[a-z0-9]{16}"));
        assertEquals(jitsi.baseUrl() + "/" + room, first.roomUrl());
        service.cancel(fixture.doctor(), first.invitationId());
        var second = newService().start(fixture.doctor(), fixture.patientId());
        assertEquals(first.roomUrl(), second.roomUrl());
        assertNotEquals(first.invitationId(), second.invitationId());
        assertEquals(room, savedRoom(fixture.patientId()));
    }

    @Test void differentPatientsHaveDifferentRooms() {
        var other = tx.execute(status -> seed());
        var first = service.start(fixture.doctor(), fixture.patientId());
        var second = service.start(other.doctor(), other.patientId());
        assertNotEquals(first.roomUrl(), second.roomUrl());
        assertNotEquals(savedRoom(fixture.patientId()), savedRoom(other.patientId()));
    }

    @Test void profileUpdateLoadedBeforeFirstCallDoesNotEraseTheRoom() throws Exception {
        var loaded = new CountDownLatch(1);
        var roomAssigned = new CountDownLatch(1);
        try (var executor = Executors.newSingleThreadExecutor()) {
            var update = executor.submit(() -> tx.executeWithoutResult(status -> {
                var patient = entities.find(Patient.class, fixture.patientId());
                assertNull(patient.getVideoRoomName());
                loaded.countDown();
                try {
                    if (!roomAssigned.await(10, TimeUnit.SECONDS)) throw new AssertionError("Room assignment timed out");
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt(); throw new AssertionError(error);
                }
                patient.setAddress("Updated profile address");
            }));
            try {
                assertTrue(loaded.await(5, TimeUnit.SECONDS));
                var invitation = service.start(fixture.doctor(), fixture.patientId());
                roomAssigned.countDown();
                update.get(5, TimeUnit.SECONDS);
                assertEquals(jitsi.baseUrl() + "/" + savedRoom(fixture.patientId()), invitation.roomUrl());
                assertEquals("Updated profile address", tx.execute(status -> entities.find(Patient.class, fixture.patientId()).getAddress()));
            } finally { roomAssigned.countDown(); }
        }
    }

    @Test void unrelatedDoctorCannotAllocateARoom() {
        var other = tx.execute(status -> seed());
        var failure = assertThrows(ApiException.class, () -> service.start(other.doctor(), fixture.patientId()));
        assertEquals(ErrorCode.FORBIDDEN, failure.getErrorCode());
        assertNull(savedRoom(fixture.patientId()));
    }

    @Test void concurrentFirstCallsWithIndependentRegistriesUseOnePersistedRoom() throws Exception {
        var firstService = newService();
        var secondService = newService();
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> { start.await(); return firstService.start(fixture.doctor(), fixture.patientId()); });
            var second = executor.submit(() -> { start.await(); return secondService.start(fixture.doctor(), fixture.patientId()); });
            start.countDown();
            var firstResult = first.get(10, TimeUnit.SECONDS);
            var secondResult = second.get(10, TimeUnit.SECONDS);
            assertEquals(firstResult.roomUrl(), secondResult.roomUrl());
            assertEquals(jitsi.baseUrl() + "/" + savedRoom(fixture.patientId()), firstResult.roomUrl());
            assertNotEquals(firstResult.invitationId(), secondResult.invitationId());
        }
    }

    @Test void firstCallWaitsForThePatientLockAndUsesTheCommittedRoom() throws Exception {
        var locked = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var started = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var holder = executor.submit(() -> tx.executeWithoutResult(status -> {
                entities.find(Patient.class, fixture.patientId(), LockModeType.PESSIMISTIC_WRITE);
                patients.assignVideoRoomName(fixture.patientId(), "ecare-k7m2p9q4x8v3n6r5");
                locked.countDown();
                try {
                    if (!release.await(10, TimeUnit.SECONDS)) throw new AssertionError("Lock release timed out");
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt(); throw new AssertionError(error);
                }
            }));
            try {
                assertTrue(locked.await(5, TimeUnit.SECONDS));
                var request = executor.submit(() -> {
                    started.countDown();
                    return service.start(fixture.doctor(), fixture.patientId());
                });
                assertTrue(started.await(5, TimeUnit.SECONDS));
                assertThrows(TimeoutException.class, () -> request.get(200, TimeUnit.MILLISECONDS));
                release.countDown();
                holder.get(5, TimeUnit.SECONDS);
                assertEquals(jitsi.baseUrl() + "/ecare-k7m2p9q4x8v3n6r5", request.get(5, TimeUnit.SECONDS).roomUrl());
            } finally { release.countDown(); }
        }
    }

    private VideoCallService newService() {
        return new VideoCallService(access, patients, users, new VideoInvitationRegistry(clock), jitsi, audit, tx);
    }

    private String savedRoom(int patientId) {
        return tx.execute(status -> entities.find(Patient.class, patientId).getVideoRoomName());
    }

    private Fixture seed() {
        var doctorUser = user(UserRole.DOCTOR);
        var elderly = user(UserRole.ELDERLY);
        var doctor = new Doctor();
        doctor.setUser(doctorUser); doctor.setSpecialty("General"); doctor.setLicenseNumber("ROOM-" + doctorUser.getUserId());
        doctor.setQualification("MD"); doctor.setYearsOfExperience(1); doctor.setRoom("1"); entities.persist(doctor);
        var patient = Patient.builder().userId(elderly.getUserId()).patientCode("ROOM-" + elderly.getUserId())
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active")
                .responsibleDoctorId(doctor.getDoctorId()).build();
        entities.persist(patient); entities.flush();
        return new Fixture(new CurrentActor(doctorUser.getUserId(), "Doctor", "127.0.0.1"),
                patient.getPatientId());
    }

    private User user(UserRole role) {
        var user = new User();
        user.setFullName("Video room test " + role);
        user.setPhone("091" + sequence.incrementAndGet()); user.setCccd("00" + user.getPhone());
        user.setRole(role); user.setStatus(UserStatus.Active); user.setPasswordHash("unused-test-hash");
        entities.persist(user); return user;
    }
}
