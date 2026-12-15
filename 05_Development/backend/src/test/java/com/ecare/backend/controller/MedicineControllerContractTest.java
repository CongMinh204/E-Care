package com.ecare.backend.controller;

import com.ecare.backend.dto.catalog.MedicineOption;
import com.ecare.backend.exception.GlobalExceptionHandler;
import com.ecare.backend.service.MedicineService;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MedicineControllerContractTest {

    private MedicineService medicineService;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        medicineService = mock(MedicineService.class);
        mvc = MockMvcBuilders.standaloneSetup(new MedicineController(medicineService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void listActiveReturns200AndMedicineOptions() throws Exception {
        MedicineOption item = new MedicineOption(
                1, "Amlodipine", "Amlor", "Thuốc hạ huyết áp", "5mg", "Viên", "Uống",
                "Amlodipine (Amlor) 5mg"
        );
        when(medicineService.listActive("huyết áp")).thenReturn(List.of(item));

        mvc.perform(get("/api/v1/medicines").param("q", "huyết áp"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Request successful"))
                .andExpect(jsonPath("$.payload[0].innName").value("Amlodipine"))
                .andExpect(jsonPath("$.payload[0].viName").value("Thuốc hạ huyết áp"))
                .andExpect(jsonPath("$.payload[0].displayName").value("Amlodipine (Amlor) 5mg"));

        verify(medicineService).listActive("huyết áp");
    }
}
