package com.ecare.backend.controller;

import com.ecare.backend.entity.*;
import com.jayway.jsonpath.JsonPath;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import com.ecare.backend.security.AuthenticatedUser;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "STRINGEE_API_KEY_SID=test",
        "STRINGEE_API_KEY_SECRET=01234567890123456789012345678901",
        "spring.datasource.url=jdbc:h2:mem:doctor-patient-api;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "ecare.serial.enabled=false"
})
@Transactional
@DirtiesContext
class DoctorPatientApiIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private EntityManager entityManager;
    private MockMvc mvc;
    private int nextPhone = 8000000;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void realSecurityControllerServiceAndDatabaseSupportTheEntireSavedAlertFlow() throws Exception {
        Doctor doctor = doctor();
        Doctor otherDoctor = doctor();
        Patient patient = Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(doctor.getDoctorId()).patientCode("API-P001")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Inactive").build();
        entityManager.persist(patient);
        Alert alert = new Alert();
        alert.setPatient(patient);
        alert.setAlertType("Vital Sign");
        alert.setSeverity("Critical");
        alert.setState("Open");
        alert.setTitle("Test saved alert");
        alert.setOccurrenceCount(5);
        alert.setTriggeredAt(LocalDateTime.of(2026, 12, 12, 8, 0));
        entityManager.persist(alert);
        entityManager.flush();
        var actor = auth(doctor);
        String path = "/api/v1/doctor/patients/" + patient.getPatientId() + "/alerts/" + alert.getId();

        mvc.perform(get("/api/v1/doctor/patients").with(authentication(actor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload[0].patientCode").value("API-P001"))
                .andExpect(jsonPath("$.payload[0].hasCriticalAlert").value(true))
                .andExpect(jsonPath("$.payload[0].lastCompletedAt").doesNotExist());
        mvc.perform(get(path).with(authentication(auth(otherDoctor))))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(post(path + "/acknowledge").with(authentication(actor)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.state").value("Acknowledged"));
        mvc.perform(post(path + "/resolve").with(authentication(actor))
                        .contentType("application/json").content("{\"note\":\"  Followed up  \"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.state").value("Resolved"))
                .andExpect(jsonPath("$.payload.resolutionNote").value("Followed up"));
        mvc.perform(get("/api/v1/doctor/patients").with(authentication(actor)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload[0].hasCriticalAlert").value(false));
        mvc.perform(get(path).with(authentication(actor)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.state").value("Resolved"));
        mvc.perform(post(path + "/resolve").with(authentication(actor))
                        .contentType("application/json").content("{\"note\":\"Overwrite\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    void onlyTheAssignedDoctorCanCallAndOnlyTheRecipientCanClaimOnce() throws Exception {
        Doctor doctor = doctor();
        Doctor other = doctor();
        User elderly = user(UserRole.ELDERLY);
        Patient patient = Patient.builder().userId(elderly.getUserId())
                .responsibleDoctorId(doctor.getDoctorId()).patientCode("CALL-P001")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entityManager.persist(patient);
        String path = "/api/v1/doctor/patients/" + patient.getPatientId() + "/calls";
        var receiver = elderlyAuth(elderly);
        mvc.perform(post(path)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(authentication(receiver))).andExpect(status().isForbidden());
        mvc.perform(post(path).with(authentication(auth(other)))).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/calls/token").with(authentication(auth(doctor))))
                .andExpect(status().isForbidden());
        var login = mvc.perform(post("/api/v1/calls/token").with(authentication(receiver)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.token").isString())
                .andReturn().getResponse().getContentAsString();
        String destination = JsonPath.read(login, "$.payload.userId");
        String jwt = JsonPath.read(login, "$.payload.token");
        var parsed = Jwts.parser().verifyWith(Keys.hmacShaKeyFor(
                "01234567890123456789012345678901".getBytes(StandardCharsets.UTF_8)))
                .build().parseSignedContent(jwt);
        assertEquals("stringee-api;v=1", parsed.getHeader().get("cty"));
        var claims = JsonPath.parse(new String(parsed.getPayload(), StandardCharsets.UTF_8));
        assertEquals("test", claims.read("$.iss", String.class));
        assertEquals(destination, claims.read("$.userId", String.class));
        assertEquals(3600L, claims.read("$.exp", Long.class) - claims.read("$.iat", Long.class));
        var outgoing = mvc.perform(post(path).with(authentication(auth(doctor))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.payload.to").value(destination))
                .andReturn().getResponse().getContentAsString();
        String caller = JsonPath.read(outgoing, "$.payload.userId");
        assertNotEquals(destination, caller);
        String claim = "/api/v1/calls/incoming/" + caller;
        mvc.perform(post(claim).with(authentication(elderlyAuth(user(UserRole.ELDERLY)))))
                .andExpect(status().isForbidden());
        mvc.perform(post(claim).with(authentication(receiver)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.doctorName").value(doctor.getUser().getFullName()));
        mvc.perform(post(claim).with(authentication(receiver))).andExpect(status().isForbidden());
        mvc.perform(post(claim + "wrong").with(authentication(receiver))).andExpect(status().isForbidden());
        var second = mvc.perform(post(path).with(authentication(auth(doctor))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        patient.setResponsibleDoctorId(other.getDoctorId());
        String next = JsonPath.read(second, "$.payload.userId");
        mvc.perform(post("/api/v1/calls/incoming/" + next).with(authentication(receiver)))
                .andExpect(status().isForbidden());
    }

    private UsernamePasswordAuthenticationToken elderlyAuth(User user) {
        var principal = new AuthenticatedUser(user.getUserId(), user.getFullName(), UserRole.ELDERLY);
        return new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_ELDERLY")));
    }

    private User user(UserRole role) {
        User user = new User();
        user.setFullName("API test " + nextPhone);
        user.setPhone("090" + nextPhone++);
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        user.setPasswordHash("unused-test-hash");
        entityManager.persist(user);
        return user;
    }

    private Doctor doctor() {
        Doctor doctor = new Doctor();
        doctor.setUser(user(UserRole.DOCTOR));
        doctor.setSpecialty("Geriatrics");
        doctor.setLicenseNumber("API-LIC-" + nextPhone++);
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(5);
        doctor.setRoom("101");
        entityManager.persist(doctor);
        return doctor;
    }

    private UsernamePasswordAuthenticationToken auth(Doctor doctor) {
        var principal = new AuthenticatedUser(doctor.getUser().getUserId(), "API Doctor", UserRole.DOCTOR);
        return new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_DOCTOR")));
    }
}
