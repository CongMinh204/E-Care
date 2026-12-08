package com.ecare.backend.exception;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import tools.jackson.databind.json.JsonMapper;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.standaloneSetup(new TestController())
                .setControllerAdvice(handler)
                .build();
    }

    @ParameterizedTest
    @EnumSource(ErrorCode.class)
    void preservesStatusAndMessageForClinicalAndAuthErrors(ErrorCode code) {
        var response = handler.handleApiException(new ApiException(code));

        assertThat(response.getStatusCode()).isEqualTo(code.getStatus());
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo(code.name());
        assertThat(response.getBody().message()).isEqualTo(code.getDefaultMessage());
        var body = JsonMapper.builder().build().valueToTree(response.getBody());
        assertThat(body.path("success").asBoolean(true)).isFalse();
        assertThat(body.has("payload")).isFalse();
    }

    @Test
    void preservesCustomClinicalErrorMessage() {
        var response = handler.handleApiException(
                new ApiException(ErrorCode.NOT_FOUND, "Patient was not found"));

        assertThat(response.getStatusCode()).isEqualTo(ErrorCode.NOT_FOUND.getStatus());
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().message()).isEqualTo("Patient was not found");
    }

    @Test
    void preservesAllFieldValidationDetails() throws Exception {
        mvc.perform(post("/validation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"\",\"heightCm\":-1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.title").value("must not be blank"))
                .andExpect(jsonPath("$.fieldErrors.heightCm").value("must be greater than 0"))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @Test
    void keepsFirstViolationForDuplicateFieldsAndExistingSummary() throws Exception {
        mvc.perform(get("/duplicate-validation"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("title: must not be blank"))
                .andExpect(jsonPath("$.fieldErrors.title").value("must not be blank"))
                .andExpect(jsonPath("$.fieldErrors.heightCm").value("must be greater than 0"));
    }

    @Test
    void returnsValidationErrorForMalformedJson() throws Exception {
        mvc.perform(post("/validation").contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").value("Some fields are missing or invalid"));
    }

    @Test
    void preservesBadRequestForInvalidPathVariable() throws Exception {
        mvc.perform(get("/items/not-a-number"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void preservesMethodNotAllowedStatusAndHeaders() throws Exception {
        mvc.perform(post("/items/1"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(header().string("Allow", "GET"))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("HTTP_ERROR"));
    }

    @Test
    void preservesNotFoundForMissingResources() throws Exception {
        mvc.perform(get("/missing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void hidesUnexpectedExceptionDetails() throws Exception {
        mvc.perform(get("/unexpected"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.message").value("An unexpected error occurred"))
                .andExpect(jsonPath("$.payload").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(
                        org.hamcrest.Matchers.containsString("sensitive SQL details"))));
    }

    record ValidatedRequest(@NotBlank String title, @Positive Integer heightCm) {}

    @RestController
    static class TestController {
        @PostMapping("/validation")
        void validate(@Valid @RequestBody ValidatedRequest body) {}

        @GetMapping("/items/{id}")
        Integer getItem(@PathVariable Integer id) {
            return id;
        }

        @GetMapping("/missing")
        void missing() throws NoResourceFoundException {
            throw new NoResourceFoundException(HttpMethod.GET, "/missing", "No resource found");
        }

        @GetMapping("/unexpected")
        void unexpected() {
            throw new IllegalStateException("sensitive SQL details");
        }

        @GetMapping("/duplicate-validation")
        void duplicateValidation() throws Exception {
            var bindingResult = new BeanPropertyBindingResult(new Object(), "request");
            bindingResult.addError(new FieldError("request", "title", "must not be blank"));
            bindingResult.addError(new FieldError("request", "title", "must be shorter"));
            bindingResult.addError(new FieldError("request", "heightCm", "must be greater than 0"));
            throw new MethodArgumentNotValidException(
                    new MethodParameter(TestController.class.getDeclaredMethod("validate", ValidatedRequest.class), 0),
                    bindingResult);
        }
    }
}
