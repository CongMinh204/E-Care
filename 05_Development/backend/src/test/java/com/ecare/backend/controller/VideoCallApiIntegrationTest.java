package com.ecare.backend.controller;

import com.ecare.backend.entity.*;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.AuditLogService;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import java.time.LocalDate;
import java.util.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.flyway.enabled=false", "spring.datasource.url=jdbc:h2:mem:video-api;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop", "ecare.serial.enabled=false",
    "ECARE_JITSI_BASE_URL=https://meet.jit.si"
})
@Transactional
@DirtiesContext
class VideoCallApiIntegrationTest {
    @Autowired WebApplicationContext context;
    @Autowired EntityManager em;
    @MockitoBean AuditLogService audit;
    MockMvc mvc;
    User doctorUser, elderly;
    Patient patient;
    static int phone = 7000000;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        doctorUser = user(UserRole.DOCTOR); elderly = user(UserRole.ELDERLY);
        var doctor = new Doctor(); doctor.setUser(doctorUser); doctor.setSpecialty("General");
        doctor.setLicenseNumber("V"+phone); doctor.setQualification("MD"); doctor.setYearsOfExperience(1); doctor.setRoom("1"); em.persist(doctor);
        patient = Patient.builder().userId(elderly.getUserId()).patientCode("V"+phone)
                .dateOfBirth(LocalDate.of(1950,1,1)).gender("Male").status("Active")
                .responsibleDoctorId(doctor.getDoctorId()).build(); em.persist(patient); em.flush();
    }

    @Test void roomInvitationContractUsesEnvelopesAndDoesNotIssueProviderTokens() throws Exception {
        var start = mvc.perform(post("/api/v1/doctor/patients/"+patient.getPatientId()+"/video-calls").with(auth(doctorUser)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload.roomUrl").isString()).andExpect(jsonPath("$.payload.status").value("PENDING"))
                .andExpect(jsonPath("$.payload.token").doesNotExist()).andExpect(jsonPath("$.code").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(start, "$.payload.invitationId");
        mvc.perform(get("/api/v1/video-calls/incoming").with(auth(elderly)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.doctorName").value(doctorUser.getFullName()))
                .andExpect(jsonPath("$.payload.roomUrl").doesNotExist());
        mvc.perform(post("/api/v1/video-calls/"+id+"/accept").with(auth(elderly)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.payload.roomUrl").isString());
        mvc.perform(post("/api/v1/video-calls/"+id+"/accept").with(auth(elderly))).andExpect(status().isOk());
        mvc.perform(delete("/api/v1/video-calls/"+id).with(auth(doctorUser)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("VIDEO_CALL_EXPIRED"));
        mvc.perform(get("/api/v1/video-calls/incoming").with(auth(elderly)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload").doesNotExist());
    }

    @Test void endpointsKeepRoleAndAuthenticationBoundaries() throws Exception {
        mvc.perform(get("/api/v1/video-calls/incoming")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mvc.perform(get("/api/v1/video-calls/incoming").with(auth(doctorUser))).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/video-calls/missing").with(auth(elderly))).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/doctor/patients/"+patient.getPatientId()+"/video-calls").with(auth(elderly)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/integrations/stringee/answer")).andExpect(status().isUnauthorized());
        patient.setResponsibleDoctorId(null); em.flush();
        mvc.perform(post("/api/v1/doctor/patients/"+patient.getPatientId()+"/video-calls").with(auth(doctorUser)))
                .andExpect(status().isForbidden());
    }

    @Test void cancellationAndDeclineHaveTypedTerminalPayloads() throws Exception {
        String response = mvc.perform(post("/api/v1/doctor/patients/"+patient.getPatientId()+"/video-calls").with(auth(doctorUser)))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(response, "$.payload.invitationId");
        mvc.perform(delete("/api/v1/video-calls/"+id).with(auth(elderly))).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/video-calls/"+id+"/decline").with(auth(elderly)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.status").value("DECLINED"))
                .andExpect(jsonPath("$.payload.roomUrl").doesNotExist());
        mvc.perform(get("/api/v1/video-calls/"+id).with(auth(doctorUser)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.roomUrl").doesNotExist());
    }

    private User user(UserRole role) {
        var u = new User(); u.setFullName(role == UserRole.DOCTOR ? "Doctor test" : "Patient test");
        u.setPhone("091"+(++phone)); u.setRole(role); u.setStatus(UserStatus.Active); u.setPasswordHash("test");
        u.setCccd("00" + u.getPhone());
        em.persist(u); return u;
    }
    private org.springframework.test.web.servlet.request.RequestPostProcessor auth(User user) {
        return authentication(new UsernamePasswordAuthenticationToken(new AuthenticatedUser(user.getUserId(), user.getFullName(), user.getRole()),
                null,List.of(new SimpleGrantedAuthority(user.getRole().getAuthority()))));
    }
}
