package com.ecare.backend.dto.appointment;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class ExamVitalsValidationTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void acceptsNormalReadingsAndEmptyFields() {
        assertThat(validator.validate(new ExamVitals(78, 130, 85, new BigDecimal("36.8"), new BigDecimal("97")))).isEmpty();
        assertThat(validator.validate(new ExamVitals(null, null, null, null, null))).isEmpty();
        assertThat(validator.validate(new ExamVitals(null, 130, null, null, null))).isEmpty();
    }

    @Test
    void rejectsSystolicNotAboveDiastolic() {
        var violations = validator.validate(new ExamVitals(78, 80, 120, null, null));
        assertThat(violations).extracting(v -> v.getPropertyPath().toString()).containsExactly("pressureOrdered");
        assertThat(validator.validate(new ExamVitals(78, 90, 90, null, null))).hasSize(1);
    }

    @Test
    void rejectsOutOfRangeValues() {
        var violations = validator.validate(new ExamVitals(300, 999, 10, new BigDecimal("50"), new BigDecimal("101")));
        assertThat(violations).extracting(v -> v.getPropertyPath().toString())
                .contains("heartRate", "systolicBp", "diastolicBp", "temperature", "spo2");
    }
}
