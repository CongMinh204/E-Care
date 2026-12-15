package com.ecare.backend.security;

import static org.mockito.Mockito.mock;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.ecare.backend.config.SecurityConfig;
import com.ecare.backend.controller.DoctorPatientController;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.service.DoctorPatientService;
import com.ecare.backend.service.DoctorPatientAlertService;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import tools.jackson.databind.json.JsonMapper;

class SecurityResponseContractTest {

    private AnnotationConfigWebApplicationContext context;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.register(TestConfig.class);
        context.refresh();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void closeContext() {
        context.close();
    }

    @Test
    void missingAuthenticationReturnsShared401Envelope() throws Exception {
        mvc.perform(get("/api/v1/doctor/probe"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.message").value("Login required or the session has expired"))
                .andExpect(jsonPath("$.payload").doesNotExist())
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());
    }

    @ParameterizedTest
    @ValueSource(strings = {"doctor", "staff", "admin"})
    void insufficientRoleReturnsShared403Envelope(String prefix) throws Exception {
        mvc.perform(get("/api/v1/" + prefix + "/probe").with(user("elderly").roles("ELDERLY")))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.message").value("You do not have permission for this action"))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @ParameterizedTest
    @CsvSource({"doctor,DOCTOR", "staff,STAFF", "admin,ADMINISTRATOR"})
    void correctRoleStillReachesEndpoint(String prefix, String role) throws Exception {
        mvc.perform(get("/api/v1/" + prefix + "/probe").with(user("test-user").roles(role)))
                .andExpect(status().isOk());
    }

    @Test
    void versionedLoginStaysPublic() throws Exception {
        mvc.perform(post("/api/v1/auth/login"))
                .andExpect(status().isOk());
    }

    @Test
    void healthStaysPublicAndUnwrapped() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(content().json("{\"status\":\"UP\"}"))
                .andExpect(jsonPath("$.success").doesNotExist())
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/doctor/patients", "/api/v1/doctor/patients/1/alerts",
            "/api/v1/doctor/patients/1/alerts/101"})
    void databasePatientEndpointsRequireAuthentication(String path) throws Exception {
        mvc.perform(get(path)).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"STAFF", "ELDERLY", "FAMILY_MEMBER", "NURSE", "CAREGIVER", "ADMINISTRATOR"})
    void databasePatientEndpointsRejectOtherRolesIncludingStaff(String role) throws Exception {
        mvc.perform(get("/api/v1/doctor/patients").with(user("other-role").roles(role)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(post("/api/v1/doctor/patients/1/alerts/101/acknowledge").with(user("other-role").roles(role)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(post("/api/v1/doctor/patients/1/alerts/101/resolve").with(user("other-role").roles(role)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void doctorPrincipalReachesTheActualPatientListController() throws Exception {
        var principal = new AuthenticatedUser(4, "Test Doctor", UserRole.DOCTOR);
        var auth = new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_DOCTOR")));
        mvc.perform(get("/api/v1/doctor/patients").with(authentication(auth)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload").isArray());
    }

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import({SecurityConfig.class, TestEndpoints.class, DoctorPatientController.class})
    static class TestConfig {
        @Bean
        DoctorPatientService doctorPatientService() {
            return mock(DoctorPatientService.class);
        }

        @Bean
        DoctorPatientAlertService doctorPatientAlertService() {
            return mock(DoctorPatientAlertService.class);
        }

        @Bean
        JwtService jwtService() {
            return mock(JwtService.class);
        }

        @Bean
        UserRepository userRepository() {
            return mock(UserRepository.class);
        }

        @Bean
        JsonMapper jsonMapper() {
            return JsonMapper.builder().build();
        }
    }

    @RestController
    static class TestEndpoints {
        @GetMapping({"/api/v1/doctor/probe", "/api/v1/staff/probe", "/api/v1/admin/probe"})
        Map<String, String> probe() {
            return Map.of("result", "ok");
        }

        @PostMapping("/api/v1/auth/login")
        Map<String, String> login() {
            return Map.of("result", "ok");
        }

        @GetMapping("/actuator/health")
        Map<String, String> health() {
            return Map.of("status", "UP");
        }
    }
}
