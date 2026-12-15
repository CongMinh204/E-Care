package com.ecare.backend.dto.caretask;

public record SaveCareTaskResultRequest(
        String taskResult,
        String observations,
        String optionalMeasurements) {
}
