package com.ecare.backend.dto.live;

public record LiveVitals(
        double g, double max, int bpm, int spo2,
        boolean finger, boolean help, boolean sos, boolean fall,
        boolean vitalsAbnormal, long abnormalSec, long receivedAt) {}