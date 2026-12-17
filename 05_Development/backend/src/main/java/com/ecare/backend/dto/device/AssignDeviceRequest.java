package com.ecare.backend.dto.device;

/** The patient who now wears the watch; null takes the watch back (it becomes free). */
public record AssignDeviceRequest(Integer patientId) {
}
