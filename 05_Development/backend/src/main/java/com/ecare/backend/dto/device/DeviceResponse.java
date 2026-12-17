package com.ecare.backend.dto.device;

import java.time.LocalDateTime;

/**
 * One watch on the Staff devices screen (UC-35). {@code status} is Active when the watch is assigned to a
 * patient, Inactive when it is free. {@code lastReadingAt} is the time of its latest saved reading, null when none.
 */
public record DeviceResponse(
        Integer deviceId,
        String deviceUid,
        String status,
        Integer patientId,
        String patientCode,
        String patientName,
        LocalDateTime assignedAt,
        LocalDateTime lastReadingAt) {
}
