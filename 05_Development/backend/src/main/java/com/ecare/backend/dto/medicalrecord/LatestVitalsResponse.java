package com.ecare.backend.dto.medicalrecord;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record LatestVitalsResponse(
        Integer patientId,
        Integer heartRate,
        BigDecimal spo2,
        LocalDateTime measuredAt
) {
}
