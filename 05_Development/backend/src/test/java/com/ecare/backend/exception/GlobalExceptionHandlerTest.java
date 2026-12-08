package com.ecare.backend.exception;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @ParameterizedTest
    @EnumSource(ErrorCode.class)
    void preservesStatusAndMessageForClinicalAndAuthErrors(ErrorCode code) {
        var response = handler.handleApiException(new ApiException(code));

        assertThat(response.getStatusCode()).isEqualTo(code.getStatus());
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo(code.name());
        assertThat(response.getBody().message()).isEqualTo(code.getDefaultMessage());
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
    void preservesFieldValidationDetails() {
        var bindingResult = new BeanPropertyBindingResult(new Object(), "request");
        bindingResult.addError(new FieldError("request", "title", "must not be blank"));
        var exception = mock(MethodArgumentNotValidException.class);
        when(exception.getBindingResult()).thenReturn(bindingResult);

        var response = handler.handleValidation(exception);

        assertThat(response.getStatusCode()).isEqualTo(ErrorCode.VALIDATION_ERROR.getStatus());
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("VALIDATION_ERROR");
        assertThat(response.getBody().message()).isEqualTo("title: must not be blank");
    }

    @Test
    void returnsValidationErrorForMalformedJson() {
        var response = handler.handleInvalidRequest(mock(HttpMessageNotReadableException.class));

        assertThat(response.getStatusCode()).isEqualTo(ErrorCode.VALIDATION_ERROR.getStatus());
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("VALIDATION_ERROR");
        assertThat(response.getBody().message()).isEqualTo(ErrorCode.VALIDATION_ERROR.getDefaultMessage());
    }
}
