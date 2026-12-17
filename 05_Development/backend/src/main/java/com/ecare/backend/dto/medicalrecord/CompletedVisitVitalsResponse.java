package com.ecare.backend.dto.medicalrecord;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record CompletedVisitVitalsResponse(
        Integer heartRate,
        Integer systolicBp,
        Integer diastolicBp,
        BigDecimal temperature,
        BigDecimal spo2,
        LocalDateTime measuredAt
) {
}
