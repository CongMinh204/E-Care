package com.ecare.backend.dto.medicalrecord;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateMedicalRecordRequest(
        @Pattern(regexp = "^(A|B|AB|O)[+-]$", message = "bloodType must be a valid ABO/Rh blood type")
        String bloodType,
        @Size(max = 2000)
        @Pattern(regexp = "(?s).*\\p{L}.*", message = "allergies must contain at least one letter")
        String allergies,
        @Size(max = 2000)
        @Pattern(regexp = "(?s).*\\p{L}.*", message = "pastDiagnoses must contain at least one letter")
        String pastDiagnoses,
        @DecimalMin("120.0") @DecimalMax("210.0") BigDecimal heightCm,
        @DecimalMin("30.0") @DecimalMax("120.0") BigDecimal weightKg
) {
}
