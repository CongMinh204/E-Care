package com.ecare.backend.dto.live;

import java.time.Instant;

public class LiveAlert {
    public long id;
    public String type;      // HEART_RATE_HIGH, SPO2_LOW, FALL, SOS
    public String title;
    public String severity;  // CRITICAL | WARNING
    public String message;
    public String status;    // OPEN | ACKNOWLEDGED | RESOLVED
    public Instant createdAt = Instant.now();
}