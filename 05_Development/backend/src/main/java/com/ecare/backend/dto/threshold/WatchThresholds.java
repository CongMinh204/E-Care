package com.ecare.backend.dto.threshold;

import com.ecare.backend.entity.AlertThreshold;
import java.util.List;

/**
 * Alert thresholds of the watch for one patient (UC-17, BR-10): heart rate below {@code heartRateLow} or above
 * {@code heartRateHigh}, or SpO2 below {@code spo2Low}, is abnormal. {@code personal} is false when the
 * defaults are used because the doctor has not set any.
 */
public record WatchThresholds(int heartRateLow, int heartRateHigh, int spo2Low, boolean personal) {

    /** AlertThreshold.vital_type values used by the watch. */
    public static final String HEART_RATE = "Heart Rate";
    public static final String SPO2 = "SpO2";

    /** Defaults when the doctor has set nothing: heart rate 60-100 bpm, SpO2 from 90%. */
    public static final WatchThresholds DEFAULTS = new WatchThresholds(60, 100, 90, false);

    /** Heart rate below the low limit. Values of 0 or less mean no reading and are never abnormal. */
    public boolean isHeartRateLow(int bpm) {
        return bpm > 0 && bpm < heartRateLow;
    }

    /** Heart rate above the high limit. */
    public boolean isHeartRateHigh(int bpm) {
        return bpm > 0 && bpm > heartRateHigh;
    }

    /** SpO2 below the low limit. Values of 0 or less mean no reading and are never abnormal. */
    public boolean isSpo2Low(int spo2) {
        return spo2 > 0 && spo2 < spo2Low;
    }

    /** Thresholds from a patient's personal rows; a vital type without a row keeps its default. */
    public static WatchThresholds from(List<AlertThreshold> rows) {
        int low = DEFAULTS.heartRateLow;
        int high = DEFAULTS.heartRateHigh;
        int spo2 = DEFAULTS.spo2Low;
        boolean personal = false;
        for (AlertThreshold row : rows) {
            if (HEART_RATE.equals(row.getVitalType())) {
                low = row.getNormalMin().intValue();
                high = row.getNormalMax().intValue();
                personal = true;
            } else if (SPO2.equals(row.getVitalType())) {
                spo2 = row.getNormalMin().intValue();
                personal = true;
            }
        }
        return new WatchThresholds(low, high, spo2, personal);
    }
}
