package com.ecare.backend.controller;

import com.ecare.backend.dto.medication.MedicationAdherenceResponse;
import com.ecare.backend.dto.medication.MedicationDoseResponse;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.exception.GlobalExceptionHandler;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.MedicationDoseService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MedicationDoseControllerContractTest {

    private static final AuthenticatedUser USER = new AuthenticatedUser(101, "Test Elderly", UserRole.ELDERLY);
    private static final CurrentActor ACTOR = new CurrentActor(101, "Elderly", "127.0.0.1");

    private final MedicationDoseService medicationDoseService = mock(MedicationDoseService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(USER, null, List.of()));
        mvc = MockMvcBuilders.standaloneSetup(new MedicationDoseController(medicationDoseService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void confirmingNonPendingDoseReturnsSpecificConflictEnvelope() throws Exception {
        when(medicationDoseService.confirmDose(ACTOR, 1001L))
                .thenThrow(new ApiException(ErrorCode.MEDICATION_DOSE_NOT_PENDING));

        mvc.perform(post("/api/v1/medication-doses/1001/confirm"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("MEDICATION_DOSE_NOT_PENDING"))
                .andExpect(jsonPath("$.message").value("Only pending medication doses can be confirmed"))
                .andExpect(jsonPath("$.payload").doesNotExist())
                .andExpect(jsonPath("$.fieldErrors").doesNotExist())
                .andExpect(jsonPath("$.stackTrace").doesNotExist());
    }

    @Test
    void confirmationOutsideClinicDayReturnsConflictEnvelope() throws Exception {
        when(medicationDoseService.confirmDose(ACTOR, 1001L))
                .thenThrow(new ApiException(ErrorCode.MEDICATION_DOSE_OUTSIDE_CONFIRMATION_WINDOW));
        mvc.perform(post("/api/v1/medication-doses/1001/confirm"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("MEDICATION_DOSE_OUTSIDE_CONFIRMATION_WINDOW"))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @Test
    void listDosesConfirmAndAdherenceReturn200WithEnvelope() throws Exception {
        LocalDateTime from = LocalDateTime.of(2026, 12, 9, 0, 0);
        LocalDateTime to = LocalDateTime.of(2026, 12, 9, 23, 59);

        MedicationDoseResponse dose = MedicationDoseResponse.builder()
                .doseId(1001L)
                .prescriptionId(55)
                .prescriptionItemId(77)
                .patientId(1)
                .medicineName("Amlodipine")
                .dosage("5")
                .unit("mg")
                .scheduledAt(LocalDateTime.of(2026, 12, 9, 8, 0))
                .status("Taken")
                .confirmedBy(101)
                .build();

        MedicationAdherenceResponse adherence = MedicationAdherenceResponse.builder()
                .patientId(1)
                .from(from)
                .to(to)
                .totalDoses(4)
                .takenDoses(3)
                .missedDoses(1)
                .pendingDoses(0)
                .adherenceRate(new BigDecimal("75.00"))
                .build();

        when(medicationDoseService.listDoses(ACTOR, 1, from, to)).thenReturn(List.of(dose));
        when(medicationDoseService.confirmDose(ACTOR, 1001L)).thenReturn(dose);
        when(medicationDoseService.getAdherence(ACTOR, 1, from, to)).thenReturn(adherence);

        mvc.perform(get("/api/v1/patients/1/medication-doses")
                        .param("from", "2026-12-09T00:00:00")
                        .param("to", "2026-12-09T23:59:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Request successful"))
                .andExpect(jsonPath("$.payload[0].doseId").value(1001));

        mvc.perform(post("/api/v1/medication-doses/1001/confirm"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Updated successfully"))
                .andExpect(jsonPath("$.payload.status").value("Taken"));

        mvc.perform(get("/api/v1/patients/1/medication-adherence")
                        .param("from", "2026-12-09T00:00:00")
                        .param("to", "2026-12-09T23:59:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload.adherenceRate").value(75.00));

        verify(medicationDoseService).listDoses(ACTOR, 1, from, to);
        verify(medicationDoseService).confirmDose(ACTOR, 1001L);
        verify(medicationDoseService).getAdherence(ACTOR, 1, from, to);
    }
}
