package com.ecare.backend.controller;

import com.ecare.backend.dto.prescription.CreatePrescriptionRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import com.ecare.backend.dto.prescription.PrescriptionResponse;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.exception.GlobalExceptionHandler;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.PrescriptionService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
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
                    .medicineId(1)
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
                        .medicineId(1).medicineName("Amlodipine").dosage("5").unit("mg")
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
                .andExpect(jsonPath("$.payload.items[0].medicineId").value(1))
                .andExpect(jsonPath("$.payload.items[0].current").value(true))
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

    @ParameterizedTest
    @ValueSource(strings = {"null", "0", "-1"})
    void createPrescriptionRequiresPositiveCatalogId(String id) throws Exception {
        mvc.perform(post("/api/v1/prescriptions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"patientId":1,"appointmentId":100,"startDate":"2026-12-09",
                                 "items":[{"medicineId":%s,"medicineName":"Amlodipine","dosage":"1","unit":"Viên",
                                 "frequencyPerDay":1,"scheduleTimes":"08:00","durationDays":3,
                                 "instructions":"Dữ liệu thử nghiệm"}]}
                                """.formatted(id)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors['items[0].medicineId']").exists());
    }

    @ParameterizedTest
    @ValueSource(strings = {"MEDICINE_NOT_AVAILABLE", "PRESCRIPTION_END_DATE_TOO_EARLY"})
    void prescriptionIdentityValidationReturnsSpecificBadRequestCode(String code) throws Exception {
        when(prescriptionService.createPrescription(eq(ACTOR), any(CreatePrescriptionRequest.class)))
                .thenThrow(new ApiException(ErrorCode.valueOf(code)));
        mvc.perform(post("/api/v1/prescriptions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"patientId":1,"appointmentId":100,"startDate":"2026-12-09",
                                 "items":[{"medicineId":1,"dosage":"1","unit":"Viên","frequencyPerDay":1,
                                 "scheduleTimes":"08:00","durationDays":3,"instructions":"Dữ liệu thử nghiệm"}]}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "DUPLICATE_MEDICINE", "MEDICINE_ALREADY_PRESCRIBED",
            "APPOINTMENT_CANCELLED", "APPOINTMENT_NOT_READY_FOR_PRESCRIPTION", "PRESCRIPTION_MEDICINE_UNRESOLVED"
    })
    void createPrescriptionPreservesSpecificConflictCode(String code) throws Exception {
        when(prescriptionService.createPrescription(eq(ACTOR), any(CreatePrescriptionRequest.class)))
                .thenThrow(new ApiException(ErrorCode.valueOf(code), "Prescription creation conflicts with current state"));

        mvc.perform(post("/api/v1/prescriptions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"patientId":1,"appointmentId":100,"startDate":"2026-12-09",
                                 "items":[{"medicineId":1,"medicineName":"Amlodipine","dosage":"1","unit":"Viên",
                                 "frequencyPerDay":1,"scheduleTimes":"08:00","durationDays":3,
                                 "instructions":"Uống theo chỉ định"}]}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.message").value("Prescription creation conflicts with current state"))
                .andExpect(jsonPath("$.payload").doesNotExist())
                .andExpect(jsonPath("$.fieldErrors").doesNotExist())
                .andExpect(jsonPath("$.stackTrace").doesNotExist());
    }

    @ParameterizedTest
    @ValueSource(strings = {"DUPLICATE_MEDICINE", "MEDICINE_ALREADY_PRESCRIBED", "PRESCRIPTION_NOT_ACTIVE"})
    void updatePrescriptionPreservesSpecificConflictCode(String code) throws Exception {
        when(prescriptionService.updatePrescription(eq(ACTOR), eq(55), any(UpdatePrescriptionRequest.class)))
                .thenThrow(new ApiException(ErrorCode.valueOf(code), "Prescription update conflicts with current state"));

        mvc.perform(put("/api/v1/prescriptions/55")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"startDate":"2026-12-09",
                                 "items":[{"medicineId":1,"medicineName":"Amlodipine","dosage":"1","unit":"Viên",
                                 "frequencyPerDay":1,"scheduleTimes":"08:00","durationDays":3,
                                 "instructions":"Uống theo chỉ định"}]}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.message").value("Prescription update conflicts with current state"))
                .andExpect(jsonPath("$.payload").doesNotExist())
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());
    }

    @Test
    void stopInactivePrescriptionReturnsSpecificConflictCode() throws Exception {
        when(prescriptionService.stopPrescription(ACTOR, 55))
                .thenThrow(new ApiException(ErrorCode.PRESCRIPTION_NOT_ACTIVE));

        mvc.perform(patch("/api/v1/prescriptions/55/stop"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("PRESCRIPTION_NOT_ACTIVE"))
                .andExpect(jsonPath("$.message").value("Only active prescriptions can be updated or stopped"))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @Test
    void listGetUpdateAndStopReturn200WithEnvelope() throws Exception {
        when(prescriptionService.listPrescriptions(ACTOR, 1)).thenReturn(List.of(sampleResponse));
        when(prescriptionService.getPrescription(ACTOR, 55)).thenReturn(sampleResponse);

        UpdatePrescriptionRequest updateReq = UpdatePrescriptionRequest.builder()
                .diagnosis("Updated")
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineId(2).medicineName("Losartan").dosage("50").unit("mg")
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
