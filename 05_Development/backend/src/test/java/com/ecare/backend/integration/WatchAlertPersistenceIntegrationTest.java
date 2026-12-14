package com.ecare.backend.integration;

import com.ecare.backend.dto.live.LiveAlert;
import com.ecare.backend.entity.*;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.DoctorPatientAlertService;
import com.ecare.backend.service.DoctorPatientService;
import com.ecare.backend.service.LiveStore;
import com.ecare.backend.service.WatchService;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.service.AuditLogService;
import com.ecare.backend.service.PatientAccessService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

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
@Transactional
@DirtiesContext
class WatchAlertPersistenceIntegrationTest {
    @Autowired private EntityManager entityManager;
    @Autowired private AlertRepository alerts;
    @Autowired private SerialReaderService serial;
    @Autowired private WatchService watch;
    @Autowired private DoctorPatientService summaries;
    @Autowired private DoctorPatientAlertService patientAlerts;
    @Autowired private WebApplicationContext context;
    @Autowired private DeviceRepository deviceRepository;
    @Autowired private DoctorRepository doctorRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private PatientAccessService patientAccess;
    @Autowired private AuditLogService auditLogService;
    private Doctor doctor;
    private Patient patient;
    private Device device;
    private MockMvc mvc;
    private int nextPhone = 7000000;

    @BeforeEach
    void setUp() {
        doctor = new Doctor();
        doctor.setUser(user(UserRole.DOCTOR));
        doctor.setSpecialty("Geriatrics");
        doctor.setLicenseNumber("WATCH-" + doctor.getUser().getUserId());
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(5);
        doctor.setRoom("101");
        entityManager.persist(doctor);
        patient = patient("WATCH-P001");
        device = new Device();
        device.setDeviceUid("TEST-WATCH");
        device.setPatient(patient);
        device.setStatus("Active");
        device.setAssignedAt(LocalDateTime.of(2026, 12, 12, 8, 0));
        entityManager.persist(device);
        entityManager.flush();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void tenthAbnormalSerialReadingPersistsAndAppearsInBothViews() throws Exception {
        data(130, 97, true, 9);
        assertThat(alerts.findAll()).isEmpty();
        data(130, 97, true, 1);
        assertThat(alerts.findAll()).hasSize(1);
        Alert saved = alerts.findAll().getFirst();
        assertThat(saved.getPatient().getPatientId()).isEqualTo(patient.getPatientId());
        assertThat(saved.getAlertType()).isEqualTo("Vital Sign");
        assertThat(saved.getVitalType()).isEqualTo("Heart Rate");
        assertThat(saved.getSeverity()).isEqualTo("Critical");
        assertThat(saved.getState()).isEqualTo("Open");
        assertThat(saved.getOccurrenceCount()).isEqualTo(1);
        assertThat(watch.alerts(actor())).extracting(alert -> alert.id).containsExactly(saved.getId());
        assertThat(summaries.list(actor()).getFirst().hasCriticalAlert()).isTrue();
        mvc.perform(get("/api/v1/watch/alerts").with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload[0].id").value(saved.getId()))
                .andExpect(jsonPath("$.payload[0].type").value("HEART_RATE"))
                .andExpect(jsonPath("$.payload[0].status").value("OPEN"))
                .andExpect(jsonPath("$.payload[0].severity").value("CRITICAL"));
        mvc.perform(get("/api/v1/doctor/patients/" + patient.getPatientId() + "/alerts")
                        .with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload[0].alertId").value(saved.getId()))
                .andExpect(jsonPath("$.payload[0].state").value("Open"));
    }

    @Test
    void fingerOffResetsDetectionAndSpO2UsesTheExistingThreshold() {
        data(80, 93, true, 9);
        data(80, 93, false, 1);
        data(80, 94, true, 1);
        data(80, 93, true, 9);
        assertThat(alerts.findAll()).isEmpty();
        data(80, 93, true, 1);
        assertThat(alerts.findAll()).hasSize(1);
        Alert saved = alerts.findAll().getFirst();
        assertThat(saved.getVitalType()).isEqualTo("SpO2");
        assertThat(saved.getSeverity()).isEqualTo("Warning");
        assertThat(summaries.list(actor()).getFirst().hasWarningAlert()).isTrue();
    }

    @ParameterizedTest
    @CsvSource({"FALL_DETECTED,Fall,FALL", "SOS_ON,SOS,SOS", "SOS_ON_VITALS,SOS,SOS"})
    void serialEventsUseSchemaTypesAndSharedDatabaseIds(String event, String type, String code) {
        event(event);
        assertThat(alerts.findAll()).hasSize(1);
        Alert saved = alerts.findAll().getFirst();
        assertThat(saved.getAlertType()).isEqualTo(type);
        assertThat(saved.getSeverity()).isEqualTo("Critical");
        LiveAlert response = watch.alerts(actor()).getFirst();
        assertThat(response.id).isEqualTo(saved.getId());
        assertThat(response.type).isEqualTo(code);
        assertThat(response.createdAt).isEqualTo(saved.getTriggeredAt()
                .atZone(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toInstant());
    }

    @Test
    void repeatedAcknowledgedAlertIsUpdatedWithoutResettingItsHandler() {
        event("SOS_ON");
        assertThat(alerts.findAll()).hasSize(1);
        Alert saved = alerts.findAll().getFirst();
        watch.acknowledge(actor(), saved.getId());
        event("SOS_ON");
        entityManager.flush();
        entityManager.clear();
        assertThat(alerts.findAll()).hasSize(1);
        saved = alerts.findById(saved.getId()).orElseThrow();
        assertThat(saved.getState()).isEqualTo("Acknowledged");
        assertThat(saved.getOccurrenceCount()).isEqualTo(2);
        assertThat(saved.getAcknowledgedBy().getUserId()).isEqualTo(doctor.getUser().getUserId());
        assertThat(watch.dashboard(actor()).openAlertCount()).isEqualTo(1);
    }

    @Test
    void watchOffEventsAndNormalReadingsDoNotResolveClinicalAlerts() {
        event("FALL_DETECTED");
        event("SOS_ON");
        event("FALL_CLEARED");
        event("SOS_OFF");
        data(80, 97, true, 1);
        assertThat(alerts.findAll()).hasSize(2).allMatch(alert -> "Open".equals(alert.getState()));
        assertThat(watch.alerts(actor())).allMatch(alert -> "OPEN".equals(alert.status));
    }

    @Test
    void resolutionFromEitherScreenIsSharedAndNewEventsPreserveHistory() throws Exception {
        event("SOS_ON");
        assertThat(alerts.findAll()).hasSize(1);
        long id = alerts.findAll().getFirst().getId();
        mvc.perform(post("/api/v1/watch/alerts/" + id + "/resolve")
                        .with(authentication(auth())).contentType("application/json")
                        .content("{\"note\":\"  Contacted patient  \"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));
        assertThat(patientAlerts.get(actor(), patient.getPatientId(), id).state()).isEqualTo("Resolved");
        assertThat(patientAlerts.get(actor(), patient.getPatientId(), id).resolutionNote()).isEqualTo("Contacted patient");
        assertThat(summaries.list(actor()).getFirst().hasCriticalAlert()).isFalse();
        event("SOS_ON");
        assertThat(alerts.findAll()).hasSize(2);
        long secondId = alerts.findAll().stream().filter(alert -> "Open".equals(alert.getState()))
                .findFirst().orElseThrow().getId();
        patientAlerts.resolve(actor(), patient.getPatientId(), secondId, "Processed from patient list");
        assertThat(watch.alerts(actor())).allMatch(alert -> "RESOLVED".equals(alert.status));
        assertThat(watch.dashboard(actor()).openAlertCount()).isZero();
        mvc.perform(post("/api/v1/watch/alerts/" + id + "/resolve")
                        .with(authentication(auth())).contentType("application/json").content("{\"note\":\"Overwrite\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    void unassignedOrInactiveDeviceCannotCreateSavedAlerts() {
        device.setPatient(null);
        entityManager.flush();
        event("SOS_ON");
        data(130, 93, true, 12);
        assertThat(alerts.findAll()).isEmpty();
        device.setPatient(patient);
        device.setStatus("Inactive");
        entityManager.flush();
        event("FALL_DETECTED");
        assertThat(alerts.findAll()).isEmpty();
        assertThatThrownBy(() -> watch.dashboard(actor())).isInstanceOf(ApiException.class);
    }

    @Test
    void reassignmentDoesNotMoveOldAlertsOrRawReadingsToTheNewPatient() {
        event("SOS_ON");
        data(130, 97, true, 9);
        Patient next = patient("WATCH-P002");
        device.setPatient(next);
        entityManager.flush();
        assertThat(watch.dashboard(actor()).heartRate().value()).isZero();
        assertThat(watch.alerts(actor())).isEmpty();
        data(130, 97, true, 1);
        assertThat(alerts.findAll()).hasSize(1);
        assertThat(watch.history(actor(), "hr").points()).hasSize(1);
        data(130, 97, true, 9);
        assertThat(alerts.findAll()).hasSize(2);
        assertThat(watch.alerts(actor())).hasSize(1)
                .allMatch(alert -> "HEART_RATE".equals(alert.type));
        assertThat(alerts.findAll()).filteredOn(alert -> alert.getAlertType().equals("SOS"))
                .allMatch(alert -> alert.getPatient().getPatientId().equals(patient.getPatientId()));
    }

    @Test
    void aDatabaseIdFromAnotherPatientCannotBeResolvedThroughTheWatch() {
        Patient other = patient("OTHER");
        Alert saved = new Alert();
        saved.setPatient(other);
        saved.setAlertType("SOS");
        saved.setTitle("Other patient");
        saved.setSeverity("Critical");
        saved.setState("Open");
        saved.setOccurrenceCount(1);
        saved.setTriggeredAt(LocalDateTime.now());
        alerts.saveAndFlush(saved);
        assertThatThrownBy(() -> watch.resolve(actor(), saved.getId(), "Wrong patient"))
                .isInstanceOfSatisfying(ApiException.class,
                        error -> assertThat(error.getErrorCode()).isEqualTo(ErrorCode.ALERT_NOT_FOUND));
        assertThat(alerts.findById(saved.getId()).orElseThrow().getState()).isEqualTo("Open");
    }

    @Test
    void acceptedFamilyCanAcknowledgeButCannotResolveAndRevokedLinksLoseAccess() throws Exception {
        User familyUser = user(UserRole.FAMILY_MEMBER);
        FamilyMember member = new FamilyMember();
        member.setUser(familyUser);
        member.setAddress("Test address");
        entityManager.persist(member);
        FamilyLink link = new FamilyLink();
        link.setFamilyMember(member);
        link.setPatient(patient);
        link.setRelationship("Child");
        link.setRequestedBy(familyUser.getUserId());
        link.setStatus("Accepted");
        link.setRequestedAt(LocalDateTime.now());
        entityManager.persist(link);
        entityManager.flush();
        event("FALL_DETECTED");
        long id = alerts.findAll().getFirst().getId();
        var familyAuth = new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(familyUser.getUserId(), "Test family", UserRole.FAMILY_MEMBER),
                null, List.of(new SimpleGrantedAuthority("ROLE_FAMILY_MEMBER")));
        mvc.perform(post("/api/v1/watch/alerts/" + id + "/acknowledge").with(authentication(familyAuth)))
                .andExpect(status().isOk());
        entityManager.clear();
        assertThat(alerts.findById(id).orElseThrow().getAcknowledgedBy().getUserId()).isEqualTo(familyUser.getUserId());
        assertThat(patientAlerts.get(actor(), patient.getPatientId(), id).state()).isEqualTo("Acknowledged");
        mvc.perform(post("/api/v1/watch/alerts/" + id + "/acknowledge").with(authentication(familyAuth)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
        mvc.perform(post("/api/v1/watch/alerts/" + id + "/resolve").with(authentication(familyAuth))
                        .contentType("application/json").content("{\"note\":\"Not permitted\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        entityManager.find(FamilyLink.class, link.getFamilyLinkId()).setStatus("Removed");
        entityManager.flush();
        mvc.perform(get("/api/v1/watch/alerts").with(authentication(familyAuth)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void anEmptyRealtimeCacheStillReadsPersistedAlertsAfterRestart() {
        event("SOS_ON");
        long id = alerts.findAll().getFirst().getId();
        WatchService restarted = new WatchService(new LiveStore(), deviceRepository, doctorRepository,
                userRepository, patientAccess, alerts, patientAlerts, auditLogService, "TEST-WATCH");
        assertThat(restarted.alerts(actor())).extracting(alert -> alert.id).containsExactly(id);
        assertThat(restarted.dashboard(actor()).online()).isFalse();
        assertThat(restarted.dashboard(actor()).openAlertCount()).isEqualTo(1);
    }

    @Test
    void watchAlertEndpointsKeepAuthenticationAndValidationEnvelopes() throws Exception {
        mvc.perform(get("/api/v1/watch/alerts"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        event("SOS_ON");
        long id = alerts.findAll().getFirst().getId();
        mvc.perform(post("/api/v1/watch/alerts/" + id + "/resolve").with(authentication(auth()))
                        .contentType("application/json").content("{\"note\":\"" + "x".repeat(501) + "\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.fieldErrors.note").exists());
        assertThat(alerts.findById(id).orElseThrow().getState()).isEqualTo("Open");
        User otherUser = user(UserRole.DOCTOR);
        Doctor other = new Doctor();
        other.setUser(otherUser);
        other.setSpecialty("Geriatrics");
        other.setLicenseNumber("OTHER-WATCH");
        other.setQualification("MD");
        other.setYearsOfExperience(1);
        other.setRoom("102");
        entityManager.persist(other);
        entityManager.flush();
        var otherAuth = new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(otherUser.getUserId(), "Other doctor", UserRole.DOCTOR),
                null, List.of(new SimpleGrantedAuthority("ROLE_DOCTOR")));
        mvc.perform(get("/api/v1/watch/alerts").with(authentication(otherAuth)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(post("/api/v1/watch/alerts/" + id + "/resolve").with(authentication(otherAuth))
                        .contentType("application/json").content("{\"note\":\"Wrong doctor\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void reassigningTheSamePatientStartsANewCacheAndDetectionSession() {
        data(130, 97, true, 9);
        device.setPatient(null);
        device.setStatus("Inactive");
        entityManager.flush();
        // No serial input occurs during the unassigned interval.
        device.setPatient(patient);
        device.setStatus("Active");
        device.setAssignedAt(device.getAssignedAt().plusSeconds(1));
        entityManager.flush();
        assertThat(watch.dashboard(actor()).online()).isFalse();
        assertThat(watch.history(actor(), "hr").points()).isEmpty();
        data(130, 97, true, 1);
        assertThat(alerts.findAll()).isEmpty();
        data(130, 97, true, 9);
        assertThat(alerts.findAll()).hasSize(1);
    }

    @Test
    void aClearingEventStillInvalidatesAnInactiveDeviceSession() {
        data(130, 97, true, 9);
        device.setStatus("Inactive");
        entityManager.flush();
        event("SOS_OFF");
        device.setStatus("Active");
        entityManager.flush();
        data(130, 97, true, 1);
        assertThat(alerts.findAll()).isEmpty();
    }

    @Test
    void storedVitalTypesDoNotInventDirectionOrDeviceProvenance() {
        Alert saved = new Alert();
        saved.setPatient(patient);
        saved.setAlertType("Vital Sign");
        saved.setVitalType("Heart Rate");
        saved.setTitle("Nhịp tim thấp");
        saved.setMessage("Nhịp tim 40 bpm.");
        saved.setSeverity("Critical");
        saved.setState("Open");
        saved.setOccurrenceCount(1);
        saved.setTriggeredAt(LocalDateTime.now());
        alerts.saveAndFlush(saved);
        assertThat(watch.alerts(actor()).getFirst().type).isEqualTo("HEART_RATE");
    }

    private void event(String event) {
        ReflectionTestUtils.invokeMethod(serial, "handle", "{\"type\":\"event\",\"event\":\"" + event + "\"}");
    }

    private void data(int bpm, int spo2, boolean finger, int count) {
        for (int i = 0; i < count; i++) {
            ReflectionTestUtils.invokeMethod(serial, "handle", "{\"type\":\"data\",\"bpm\":" + bpm
                    + ",\"spo2\":" + spo2 + ",\"finger\":" + (finger ? 1 : 0) + "}");
        }
    }

    private User user(UserRole role) {
        User user = new User();
        user.setFullName("Watch test " + nextPhone);
        user.setPhone("091" + nextPhone++);
        user.setCccd("00" + user.getPhone());
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        user.setPasswordHash("unused-test-hash");
        entityManager.persist(user);
        return user;
    }

    private Patient patient(String code) {
        Patient patient = Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                .patientCode(code).responsibleDoctorId(doctor.getDoctorId()).status("Active")
                .gender("Other").dateOfBirth(java.time.LocalDate.of(1950, 1, 1)).build();
        entityManager.persist(patient);
        return patient;
    }

    private CurrentActor actor() {
        return new CurrentActor(doctor.getUser().getUserId(), "Doctor", "127.0.0.1");
    }

    private UsernamePasswordAuthenticationToken auth() {
        return new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(doctor.getUser().getUserId(), "Watch Doctor", UserRole.DOCTOR),
                null, List.of(new SimpleGrantedAuthority("ROLE_DOCTOR")));
    }
}
