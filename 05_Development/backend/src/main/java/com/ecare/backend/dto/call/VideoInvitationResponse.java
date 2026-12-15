package com.ecare.backend.dto.call;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record VideoInvitationResponse(String invitationId, Integer patientId, String doctorName,
        VideoInvitationStatus status, Instant invitationExpiresAt, Instant roomExpiresAt, String roomUrl) {
    @Override public String toString() { return "VideoInvitationResponse[redacted]"; }
}
