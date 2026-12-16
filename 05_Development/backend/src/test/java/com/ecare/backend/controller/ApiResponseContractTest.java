package com.ecare.backend.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.ecare.backend.dto.auth.*;
import com.ecare.backend.dto.careplan.*;
import com.ecare.backend.dto.live.ResolveAlertRequest;
import com.ecare.backend.dto.medicalrecord.*;
import com.ecare.backend.dto.patient.*;
import com.ecare.backend.entity.Platform;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.GlobalExceptionHandler;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.json.JsonMapper;

class ApiResponseContractTest {

    private static final AuthenticatedUser USER = new AuthenticatedUser(4, "Test Doctor", UserRole.DOCTOR);
    private static final CurrentActor ACTOR = new CurrentActor(4, "Doctor", "127.0.0.1");
    private final AuthService authService = mock(AuthService.class);
    private final PasswordResetService passwordResetService = mock(PasswordResetService.class);
    private final ProfileService profileService = mock(ProfileService.class);
    private final PatientService patientService = mock(PatientService.class);
    private final DoctorPatientService doctorPatientService = mock(DoctorPatientService.class);
    private final DoctorPatientAlertService doctorPatientAlertService = mock(DoctorPatientAlertService.class);
    private final MedicalRecordService medicalRecordService = mock(MedicalRecordService.class);
    private final MedicalRecordPdfService medicalRecordPdfService = mock(MedicalRecordPdfService.class);
    private final CarePlanService carePlanService = mock(CarePlanService.class);
    private final JsonMapper mapper = JsonMapper.builder().build();
    private final UserInfoResponse userInfo =
            new UserInfoResponse(4, "Test Doctor", null, "0900000000", "012345678901", UserRole.DOCTOR, null);
    private final ChronicConditionResponse condition =
            new ChronicConditionResponse(3, 2, "Test condition", null, "Normal", null, "Active", 4);
    private final MedicalRecordResponse medicalRecord =
            new MedicalRecordResponse(2, 1, "O", null, null, null, null, 4, List.of(condition), List.of(), null, null);
    private final CarePlanResponse carePlan = new CarePlanResponse(
            5, 1, 9, "Test Doctor", "Test goals", null, LocalDate.of(2026, 12, 8), null, "Active");
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(USER, null, List.of()));
        mvc = MockMvcBuilders.standaloneSetup(new AuthController(authService, passwordResetService, profileService),
                        new PatientController(patientService), new MedicalRecordController(medicalRecordService, medicalRecordPdfService),
                        new CarePlanController(carePlanService),
                        new DoctorPatientController(doctorPatientService, doctorPatientAlertService))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void loginWrapsTokenAndUser() throws Exception {
        var request = new LoginRequest("0900000000", "fake-test-password", Platform.WEB);
        var response = new LoginResponse("fake-test-token", Instant.parse("2026-12-08T12:00:00Z"), userInfo);
        when(authService.login(request, "127.0.0.1")).thenReturn(response);

        assertSuccess(json(post("/api/v1/auth/login"), request), 200, "Login successful", response);
        verify(authService).login(request, "127.0.0.1");
    }

    @Test
    void elderlyCccdAndGenderAreIncludedOnLoginAndSessionRestore() throws Exception {
        var elderly = new AuthenticatedUser(6, "Sample", UserRole.ELDERLY);
        var info = new UserInfoResponse(6, "Sample", null, "0900000006", "012345678901", UserRole.ELDERLY, "Female");
        var request = new LoginRequest("0900000006", "fake-test-password", Platform.MOBILE);
        when(authService.login(request, "127.0.0.1")).thenReturn(new LoginResponse("test", Instant.EPOCH, info));
        when(authService.currentUser(elderly)).thenReturn(info);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(elderly, null, List.of()));

        mvc.perform(json(post("/api/v1/auth/login"), request))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.user.gender").value("Female"))
                .andExpect(jsonPath("$.payload.user.cccd").value("012345678901"));
        mvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.gender").value("Female"))
                .andExpect(jsonPath("$.payload.cccd").value("012345678901"));
    }

    @Test
    void currentUserWrapsUserInfo() throws Exception {
        when(authService.currentUser(USER)).thenReturn(userInfo);

        assertSuccess(get("/api/v1/auth/me"), 200, "Request successful", userInfo);
        verify(authService).currentUser(USER);
    }

    @Test
    void logoutKeepsNoContentResponse() throws Exception {
        mvc.perform(post("/api/v1/auth/logout"))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));
        verify(authService).logout(USER, "127.0.0.1");
    }

    @Test
    void patientListWrapsListAndPreservesFilters() throws Exception {
        var patient = new PatientSummaryResponse(
                1, "TEST001", "Test Patient", "0900000001", null, null, 9, "Active");
        when(patientService.listPatients(ACTOR, "Test", "Active")).thenReturn(List.of(patient));

        assertSuccess(get("/api/v1/patients").param("search", "Test").param("status", "Active"),
                200, "Request successful", List.of(patient));
        verify(patientService).listPatients(ACTOR, "Test", "Active");
    }

    @Test
    void patientListKeepsEmptyPayload() throws Exception {
        when(patientService.listPatients(ACTOR, null, null)).thenReturn(List.of());

        assertSuccess(get("/api/v1/patients"), 200, "Request successful", List.of());
    }

    @Test
    void doctorPatientListHasItsOwnSuccessfulEmptyRoute() throws Exception {
        mvc.perform(get("/api/v1/doctor/patients"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload").isArray())
                .andExpect(jsonPath("$.payload").isEmpty());
        verify(doctorPatientService).list(ACTOR);
    }

    @Test
    void doctorPatientSummaryReturnsDtoAndOmitsMissingVisitDates() throws Exception {
        when(doctorPatientService.list(ACTOR)).thenReturn(List.of(
                new DoctorPatientSummaryResponse(1, "TEST001", "Test Patient", "0900000001", "Other", 76,
                        List.of("Condition"), null, null, false, true, false, true, false, null, null, null)));

        mvc.perform(get("/api/v1/doctor/patients"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload[0].patientId").value(1))
                .andExpect(jsonPath("$.payload[0].activeConditions[0]").value("Condition"))
                .andExpect(jsonPath("$.payload[0].hasCriticalAlert").value(true))
                .andExpect(jsonPath("$.payload[0].hasWarningAlert").value(false))
                .andExpect(jsonPath("$.payload[0].lastCompletedAt").doesNotExist())
                .andExpect(jsonPath("$.payload[0].nextBookedAt").doesNotExist())
                .andExpect(jsonPath("$.payload[0].user").doesNotExist())
                .andExpect(jsonPath("$.code").doesNotExist());
    }

    @Test
    void doctorPatientAlertsHaveTheirOwnSuccessfulEmptyRoute() throws Exception {
        mvc.perform(get("/api/v1/doctor/patients/1/alerts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload").isEmpty());
        verify(doctorPatientAlertService).list(ACTOR, 1);
    }

    @Test
    void doctorPatientAlertDetailAndActionsUseDatabaseIdsAndDtoEnvelope() throws Exception {
        var alert = new PatientAlertResponse(101L, 1, "TEST001", "Test Patient", "Test alert", "Details",
                "CRITICAL", "OPEN", LocalDateTime.of(2026, 12, 12, 8, 0), null);
        when(doctorPatientAlertService.get(ACTOR, 1, 101L)).thenReturn(alert);
        when(doctorPatientAlertService.acknowledge(ACTOR, 1, 101L)).thenReturn(alert);
        when(doctorPatientAlertService.resolve(ACTOR, 1, 101L, "Follow up")).thenReturn(alert);

        for (MockHttpServletRequestBuilder request : List.of(
                get("/api/v1/doctor/patients/1/alerts/101"),
                post("/api/v1/doctor/patients/1/alerts/101/acknowledge"),
                json(post("/api/v1/doctor/patients/1/alerts/101/resolve"), new ResolveAlertRequest("Follow up")))) {
            mvc.perform(request).andExpect(status().isOk())
                    .andExpect(jsonPath("$.success").value(true))
                    .andExpect(jsonPath("$.payload.alertId").value(101))
                    .andExpect(jsonPath("$.payload.patientId").value(1))
                    .andExpect(jsonPath("$.payload.state").value("OPEN"))
                    .andExpect(jsonPath("$.payload.triggeredAt").value("2026-12-12T08:00:00"))
                    .andExpect(jsonPath("$.payload.patient").doesNotExist())
                    .andExpect(jsonPath("$.payload.resolutionNote").doesNotExist());
        }
        verify(doctorPatientAlertService).resolve(ACTOR, 1, 101L, "Follow up");
    }

    @Test
    void doctorAlertValidationAndBusinessErrorsKeepTheirHttpStatus() throws Exception {
        mvc.perform(json(post("/api/v1/doctor/patients/1/alerts/101/resolve"),
                        new ResolveAlertRequest("x".repeat(501))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.note").exists());
        verify(doctorPatientAlertService, never()).resolve(any(), any(), any(), any());

        when(doctorPatientAlertService.get(ACTOR, 1, 101L)).thenThrow(new ApiException(ErrorCode.ALERT_NOT_FOUND));
        mvc.perform(get("/api/v1/doctor/patients/1/alerts/101"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ALERT_NOT_FOUND"));
        when(doctorPatientAlertService.acknowledge(ACTOR, 1, 101L)).thenThrow(new ApiException(ErrorCode.CONFLICT));
        mvc.perform(post("/api/v1/doctor/patients/1/alerts/101/acknowledge"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
        when(doctorPatientAlertService.list(ACTOR, 2)).thenThrow(new ApiException(ErrorCode.FORBIDDEN));
        mvc.perform(get("/api/v1/doctor/patients/2/alerts"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void patientProfileWrapsProfile() throws Exception {
        var profile = new PatientProfileResponse(1, 6, "TEST001", "Test Patient",
                "0900000001", null, "012345678901", null, null, null, null, null, 9, "Test Doctor", "Active", 2);
        when(patientService.getPatientProfile(ACTOR, 1)).thenReturn(profile);

        assertSuccess(get("/api/v1/patients/1"), 200, "Request successful", profile);
        mvc.perform(get("/api/v1/patients/1"))
                .andExpect(jsonPath("$.payload.cccd").value("012345678901"));
        verify(patientService, times(2)).getPatientProfile(ACTOR, 1);
    }

    @Test
    void medicalRecordWrapsNestedConditionsAndAppointments() throws Exception {
        when(medicalRecordService.getMedicalRecord(ACTOR, 1)).thenReturn(medicalRecord);

        assertSuccess(get("/api/v1/patients/1/medical-record"), 200, "Request successful", medicalRecord);
        verify(medicalRecordService).getMedicalRecord(ACTOR, 1);
    }

    @Test
    void latestExamVitalsUsesTheSharedEnvelopeForValuesAndEmptyMeasurements() throws Exception {
        when(medicalRecordService.getLatestExamVitals(ACTOR, 1)).thenReturn(
                new LatestVitalsResponse(1, 78, null, LocalDateTime.of(2026, 12, 3, 8, 25)));
        mvc.perform(get("/api/v1/patients/1/vitals/latest-exam"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Request successful"))
                .andExpect(jsonPath("$.payload.patientId").value(1))
                .andExpect(jsonPath("$.payload.heartRate").value(78))
                .andExpect(jsonPath("$.payload.spo2").doesNotExist())
                .andExpect(jsonPath("$.payload.measuredAt").value("2026-12-03T08:25:00"))
                .andExpect(jsonPath("$.code").doesNotExist());
        mvc.perform(get("/api/v1/patients/2/vitals/latest-exam"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @Test
    void latestSavedVitalsReturnSuccessfulEmptyResultWhenNoMeasurementExists() throws Exception {
        mvc.perform(get("/api/v1/patients/1/vitals/latest"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload").doesNotExist())
                .andExpect(jsonPath("$.code").doesNotExist());
        verify(medicalRecordService).getLatestVitals(ACTOR, 1);
    }

    @Test
    void latestSavedVitalsReturnPatientMetricsAndTheirOriginalTime() throws Exception {
        when(medicalRecordService.getLatestVitals(ACTOR, 1)).thenReturn(
                new LatestVitalsResponse(1, 78, new java.math.BigDecimal("96.50"),
                        LocalDateTime.of(2026, 12, 3, 8, 25)));

        mvc.perform(get("/api/v1/patients/1/vitals/latest"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload.patientId").value(1))
                .andExpect(jsonPath("$.payload.heartRate").value(78))
                .andExpect(jsonPath("$.payload.spo2").value(96.5))
                .andExpect(jsonPath("$.payload.measuredAt").value("2026-12-03T08:25:00"))
                .andExpect(jsonPath("$.code").doesNotExist());
    }

    @Test
    void latestSavedVitalsOmitMissingMetricAndPreserveForbiddenEnvelope() throws Exception {
        when(medicalRecordService.getLatestVitals(ACTOR, 1)).thenReturn(
                new LatestVitalsResponse(1, null, new java.math.BigDecimal("95.50"),
                        LocalDateTime.of(2026, 12, 4, 9, 0)));
        mvc.perform(get("/api/v1/patients/1/vitals/latest"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.heartRate").doesNotExist())
                .andExpect(jsonPath("$.payload.spo2").value(95.5));

        when(medicalRecordService.getLatestVitals(ACTOR, 2)).thenThrow(new ApiException(ErrorCode.FORBIDDEN));
        mvc.perform(get("/api/v1/patients/2/vitals/latest"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @Test
    void medicalRecordReturnsActualCheckInSeparateFromScheduledTime() throws Exception {
        var appointment = new AppointmentSummaryDto(10, 9, "Test Doctor",
                LocalDateTime.of(2026, 12, 3, 9, 0), LocalDateTime.of(2026, 12, 3, 9, 30),
                "Completed", null, null, null, LocalDateTime.of(2026, 12, 3, 8, 25));
        var response = new MedicalRecordResponse(2, 1, null, null, null, null, null, 4,
                List.of(), List.of(appointment), null, null);
        when(medicalRecordService.getMedicalRecord(ACTOR, 1)).thenReturn(response);

        mvc.perform(get("/api/v1/patients/1/medical-record"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload.appointments[0].scheduledStart").value("2026-12-03T09:00:00"))
                .andExpect(jsonPath("$.payload.appointments[0].checkInTime").value("2026-12-03T08:25:00"));
    }

    @Test
    void updateMedicalRecordWrapsUpdatedRecord() throws Exception {
        var request = new UpdateMedicalRecordRequest("O+", null, null, null, null);
        when(medicalRecordService.updateMedicalRecord(ACTOR, 1, request)).thenReturn(medicalRecord);

        assertSuccess(json(put("/api/v1/patients/1/medical-record"), request),
                200, "Updated successfully", medicalRecord);
        verify(medicalRecordService).updateMedicalRecord(ACTOR, 1, request);
    }

    @Test
    void addConditionKeepsCreatedStatus() throws Exception {
        var request = new CreateChronicConditionRequest("Test condition", LocalDate.of(2026, 12, 1), "Normal", null);
        when(medicalRecordService.addChronicCondition(ACTOR, 1, request)).thenReturn(condition);

        assertSuccess(json(post("/api/v1/patients/1/chronic-conditions"), request),
                201, "Created successfully", condition);
        verify(medicalRecordService).addChronicCondition(ACTOR, 1, request);
    }

    @Test
    void updateConditionWrapsUpdatedCondition() throws Exception {
        var request = new UpdateChronicConditionRequest("Test condition", null, "Normal", null, "Active");
        when(medicalRecordService.updateChronicCondition(ACTOR, 3, request)).thenReturn(condition);

        assertSuccess(json(put("/api/v1/chronic-conditions/3"), request),
                200, "Updated successfully", condition);
        verify(medicalRecordService).updateChronicCondition(ACTOR, 3, request);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void duplicateChronicConditionReturnsSpecificConflictEnvelope(boolean update) throws Exception {
        MockHttpServletRequestBuilder request;
        if (update) {
            var body = new UpdateChronicConditionRequest("Test condition", null, null, null, "Active");
            when(medicalRecordService.updateChronicCondition(ACTOR, 3, body))
                    .thenThrow(new ApiException(ErrorCode.DUPLICATE_CHRONIC_CONDITION));
            request = json(put("/api/v1/chronic-conditions/3"), body);
        } else {
            var body = new CreateChronicConditionRequest("Test condition", LocalDate.of(2020, 1, 1), null, null);
            when(medicalRecordService.addChronicCondition(ACTOR, 1, body))
                    .thenThrow(new ApiException(ErrorCode.DUPLICATE_CHRONIC_CONDITION));
            request = json(post("/api/v1/patients/1/chronic-conditions"), body);
        }

        mvc.perform(request)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("DUPLICATE_CHRONIC_CONDITION"))
                .andExpect(jsonPath("$.message").value("An active chronic condition with this name already exists"))
                .andExpect(jsonPath("$.payload").doesNotExist())
                .andExpect(jsonPath("$.fieldErrors").doesNotExist())
                .andExpect(jsonPath("$.stackTrace").doesNotExist());
    }

    @Test
    void carePlanListWrapsPlans() throws Exception {
        when(carePlanService.listCarePlans(ACTOR, 1)).thenReturn(List.of(carePlan));

        assertSuccess(get("/api/v1/patients/1/care-plans"), 200, "Request successful", List.of(carePlan));
        verify(carePlanService).listCarePlans(ACTOR, 1);
    }

    @Test
    void createCarePlanKeepsCreatedStatus() throws Exception {
        var request = new CreateCarePlanRequest("Test goals", null, LocalDate.of(2026, 12, 8), null);
        when(carePlanService.createCarePlan(ACTOR, 1, request)).thenReturn(carePlan);

        assertSuccess(json(post("/api/v1/patients/1/care-plans"), request),
                201, "Created successfully", carePlan);
        verify(carePlanService).createCarePlan(ACTOR, 1, request);
    }

    @Test
    void updateCarePlanWrapsUpdatedPlan() throws Exception {
        var request = new UpdateCarePlanRequest("Test goals", null, LocalDate.of(2026, 12, 8), null, "Active");
        when(carePlanService.updateCarePlan(ACTOR, 5, request)).thenReturn(carePlan);

        assertSuccess(json(put("/api/v1/care-plans/5"), request), 200, "Updated successfully", carePlan);
        verify(carePlanService).updateCarePlan(ACTOR, 5, request);
    }

    @Test
    void unversionedPatientEndpointIsNotMapped() throws Exception {
        mvc.perform(get("/api/patients"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        verifyNoInteractions(patientService);
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, Object body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body));
    }

    private void assertSuccess(MockHttpServletRequestBuilder request, int statusCode,
                               String message, Object payload) throws Exception {
        var result = mvc.perform(request)
                .andExpect(status().is(statusCode))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andReturn();
        var body = mapper.readTree(result.getResponse().getContentAsString());
        assertThat(body.size()).isEqualTo(3);
        assertThat(body.path("success").asBoolean()).isTrue();
        assertThat(body.path("message").asString()).isEqualTo(message);
        assertThat(body.get("payload")).isEqualTo(mapper.valueToTree(payload));
    }
}
