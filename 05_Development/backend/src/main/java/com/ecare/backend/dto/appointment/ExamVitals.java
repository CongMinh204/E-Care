package com.ecare.backend.dto.appointment;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;

/** Vital signs the doctor measures during a visit; every value is optional. Saved as a VitalReading. */
public record ExamVitals(
        @Min(20) @Max(250) Integer heartRate,
        @Min(50) @Max(260) Integer systolicBp,
        @Min(30) @Max(160) Integer diastolicBp,
        @DecimalMin("30.0") @DecimalMax("45.0") BigDecimal temperature,
        @DecimalMin("50.0") @DecimalMax("100.0") BigDecimal spo2) {

    /** Systolic must be above diastolic when both are given (80/120 is a typing mistake). */
    @JsonIgnore
    @AssertTrue(message = "systolicBp must be greater than diastolicBp")
    public boolean isPressureOrdered() {
        return systolicBp == null || diastolicBp == null || systolicBp > diastolicBp;
    }

    @JsonIgnore
    public boolean isEmpty() {
        return heartRate == null && systolicBp == null && diastolicBp == null && temperature == null && spo2 == null;
    }
}
