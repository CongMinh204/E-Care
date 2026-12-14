package com.ecare.backend.controller;

import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.*;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.*;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class MedicalRecordPdfControllerContractTest {
    @Mock MedicalRecordService records;
    @Mock MedicalRecordPdfService pdf;
    @InjectMocks MedicalRecordController controller;
    private MockMvc mvc;
    private final CurrentActor actor = new CurrentActor(300, "Doctor", "127.0.0.1");

    @BeforeEach
    void setUp() {
        var user = new AuthenticatedUser(300, "Test Doctor", UserRole.DOCTOR);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user, null, List.of()));
        mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @AfterEach void clear() { SecurityContextHolder.clearContext(); }

    @Test
    void servesTheAuthenticatedPdfInlineWithoutJsonWrapping() throws Exception {
        byte[] bytes = "%PDF-test".getBytes(StandardCharsets.US_ASCII);
        when(pdf.export(actor, 7)).thenReturn(bytes);
        mvc.perform(get("/api/v1/patients/7/medical-record.pdf"))
                .andExpect(status().isOk()).andExpect(content().contentType("application/pdf"))
                .andExpect(header().string("Content-Disposition", containsString("inline")))
                .andExpect(header().string("Content-Disposition", containsString("benh-an-ngoai-tru-7.pdf")))
                .andExpect(content().bytes(bytes));
    }

    @Test
    void missingAuthenticationIsAJson401() throws Exception {
        SecurityContextHolder.clearContext();
        mvc.perform(get("/api/v1/patients/7/medical-record.pdf"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        verifyNoInteractions(pdf);
    }

    @Test
    void forbiddenAndMissingRecordsKeepJsonErrorStatuses() throws Exception {
        when(pdf.export(actor, 7)).thenThrow(new ApiException(ErrorCode.FORBIDDEN));
        when(pdf.export(actor, 8)).thenThrow(new ApiException(ErrorCode.NOT_FOUND));
        mvc.perform(get("/api/v1/patients/7/medical-record.pdf"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get("/api/v1/patients/8/medical-record.pdf"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }
}
