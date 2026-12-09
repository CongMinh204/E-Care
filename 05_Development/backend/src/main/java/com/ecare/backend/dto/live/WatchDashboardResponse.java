package com.ecare.backend.dto.live;

import java.util.List;

/** Live screen of the watch: latest reading, short history and the first open alert. */
public record WatchDashboardResponse(
        WatchPatient patient,
        boolean online,
        boolean fingerOn,
        Long updatedAt,
        Metric heartRate,
        Metric spo2,
        Accel accel,
        boolean help,
        boolean fall,
        boolean sos,
        LiveAlert openAlert,
        long openAlertCount) {

    /** The patient the watch is assigned to (Device.patient_id). */
    public record WatchPatient(Integer patientId, String patientCode, String name, String initials, Integer age,
                               String phone) {}

    /** status: NONE | NORMAL | WARNING | CRITICAL; spark: the last 8 samples. */
    public record Metric(int value, String status, List<Integer> spark) {}

    public record Accel(double g, double max) {}
}
