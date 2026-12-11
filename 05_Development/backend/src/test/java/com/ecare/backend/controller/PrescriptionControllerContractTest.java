package com.ecare.backend.controller;

import com.ecare.backend.dto.prescription.CreatePrescriptionRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import com.ecare.backend.dto.prescription.PrescriptionResponse;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.GlobalExceptionHandler;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.PrescriptionService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PrescriptionControllerContractTest {

    private static final AuthenticatedUser USER = new AuthenticatedUser(4, "Test Doctor", UserRole.DOCTOR);
    private static final CurrentActor ACTOR = new CurrentActor(4, "Doctor", "127.0.0.1");

    private final PrescriptionService prescriptionService = mock(PrescriptionService.class);
    private final JsonMapper mapper = JsonMapper.builder().build();
    private MockMvc mvc;

    private final PrescriptionResponse sampleResponse = PrescriptionResponse.builder()
            .prescriptionId(55)
            .patientId(1)
            .doctorId(10)
            .doctorName("Test Doctor")
            .appointmentId(100)
            .diagnosis("Hypertension")
            .startDate(LocalDate.of(2026, 12, 9))
            .status("Active")
            .items(List.of(PrescriptionItemResponse.builder()
                    .itemId(77)
                    .medicineName("Amlodipine")
                    .dosage("5")
                    .unit("mg")
                    .frequencyPerDay(1)
                    .scheduleTimes("08:00")
                    .durationDays(5)
                    .build()))
            .build();

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(USER, null, List.of()));
        mvc = MockMvcBuilders.standaloneSetup(new PrescriptionController(prescriptionService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void createPrescriptionReturns201AndEnvelope() throws Exception {
        CreatePrescriptionRequest req = CreatePrescriptionRequest.builder()
                .patientId(1)
                .appointmentId(100)
                .diagnosis("Hypertension")
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineName("Amlodipine").dosage("5").unit("mg")
                        .frequencyPerDay(1).scheduleTimes("08:00").durationDays(5)
                        .instructions("Uống sau ăn sáng").build()))
                .build();
        when(prescriptionService.createPrescription(ACTOR, req)).thenReturn(sampleResponse);

        mvc.perform(post("/api/v1/prescriptions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Created successfully"))
                .andExpect(jsonPath("$.payload.prescriptionId").value(55))
                .andExpect(jsonPath("$.payload.items[0].medicineName").value("Amlodipine"));

        verify(prescriptionService).createPrescription(ACTOR, req);
    }

    @Test
    void createPrescriptionRejectsEmptyItemsWithFieldErrors() throws Exception {
        CreatePrescriptionRequest invalid = CreatePrescriptionRequest.builder()
                .patientId(1)
                .appointmentId(100)
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of())
                .build();

        mvc.perform(post("/api/v1/prescriptions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(invalid)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.items").exists());
    }

    @Test
    void listGetUpdateAndStopReturn200WithEnvelope() throws Exception {
        when(prescriptionService.listPrescriptions(ACTOR, 1)).thenReturn(List.of(sampleResponse));
        when(prescriptionService.getPrescription(ACTOR, 55)).thenReturn(sampleResponse);

        UpdatePrescriptionRequest updateReq = UpdatePrescriptionRequest.builder()
                .diagnosis("Updated")
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineName("Losartan").dosage("50").unit("mg")
                        .frequencyPerDay(1).scheduleTimes("08:00").durationDays(5)
                        .instructions("Uống sau ăn sáng").build()))
                .build();
        when(prescriptionService.updatePrescription(ACTOR, 55, updateReq)).thenReturn(sampleResponse);
        when(prescriptionService.stopPrescription(ACTOR, 55)).thenReturn(sampleResponse);

        mvc.perform(get("/api/v1/patients/1/prescriptions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload[0].prescriptionId").value(55));

        mvc.perform(get("/api/v1/prescriptions/55"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.prescriptionId").value(55));

        mvc.perform(put("/api/v1/prescriptions/55")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Updated successfully"));

        mvc.perform(patch("/api/v1/prescriptions/55/stop"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Updated successfully"));
    }
}
