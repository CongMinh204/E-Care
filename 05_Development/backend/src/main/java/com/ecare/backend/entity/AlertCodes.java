package com.ecare.backend.entity;

/**
 * Upper-case codes stored in the Alert table (checked by the CK_Alert_* constraints, V17).
 * Use these constants instead of string literals.
 */
public final class AlertCodes {

    // alert_type
    public static final String TYPE_VITAL_SIGN = "VITAL_SIGN";
    public static final String TYPE_FALL = "FALL";
    public static final String TYPE_SOS = "SOS";
    public static final String TYPE_SYMPTOM = "SYMPTOM";

    // vital_type (only for TYPE_VITAL_SIGN)
    public static final String VITAL_HEART_RATE = "HEART_RATE";
    public static final String VITAL_SPO2 = "SPO2";
    public static final String VITAL_BLOOD_PRESSURE = "BLOOD_PRESSURE";
    public static final String VITAL_TEMPERATURE = "TEMPERATURE";

    // severity
    public static final String SEVERITY_WARNING = "WARNING";
    public static final String SEVERITY_CRITICAL = "CRITICAL";

    // state: OPEN -> ACKNOWLEDGED -> RESOLVED (BR-14)
    public static final String STATE_OPEN = "OPEN";
    public static final String STATE_ACKNOWLEDGED = "ACKNOWLEDGED";
    public static final String STATE_RESOLVED = "RESOLVED";

    private AlertCodes() {
    }
}
