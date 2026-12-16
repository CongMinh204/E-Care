package com.ecare.backend.dto.threshold;

/** One patient of the threshold screen: who, the watch worn (null when none) and the thresholds in use. */
public record PatientThresholdResponse(
        Integer patientId,
        String patientCode,
        String fullName,
        Integer age,
        String deviceUid,
        int heartRateLow,
        int heartRateHigh,
        int spo2Low,
        boolean personal) {
}
