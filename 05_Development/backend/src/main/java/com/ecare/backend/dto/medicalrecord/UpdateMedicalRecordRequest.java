package com.ecare.backend.dto.medicalrecord;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateMedicalRecordRequest(
        @Size(max = 5) String bloodType,
        String allergies,
        String pastDiagnoses,
        @DecimalMin("30.0") @DecimalMax("300.0") BigDecimal heightCm,
        @DecimalMin("10.0") @DecimalMax("500.0") BigDecimal weightKg
) {
}
