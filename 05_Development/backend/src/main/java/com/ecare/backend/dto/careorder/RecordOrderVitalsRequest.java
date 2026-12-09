package com.ecare.backend.dto.careorder;

import java.math.BigDecimal;

public record RecordOrderVitalsRequest(
        Integer heartRate,
        BigDecimal spo2,
        Integer systolicBp,
        Integer diastolicBp,
        BigDecimal temperature) {
}
