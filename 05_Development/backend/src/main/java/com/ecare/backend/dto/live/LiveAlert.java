package com.ecare.backend.dto.live;

import java.time.Instant;

public class LiveAlert {
    public long id;
    public String type;      // HEART_RATE, SPO2, BLOOD_PRESSURE, TEMPERATURE, VITAL_SIGN, FALL, SOS
    public String title;
    public String severity;  // CRITICAL | WARNING
    public String message;
    public String status;    // OPEN | ACKNOWLEDGED | RESOLVED
    public String note;      // the doctor's note when resolving
    public Instant createdAt = Instant.now();
}
