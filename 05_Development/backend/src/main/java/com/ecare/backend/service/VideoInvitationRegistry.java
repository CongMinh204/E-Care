package com.ecare.backend.service;

import com.ecare.backend.dto.call.VideoInvitationStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import static com.ecare.backend.dto.call.VideoInvitationStatus.*;

/** Invitation metadata for one backend instance; never a source of meeting/media status. */
@Component
@RequiredArgsConstructor
public class VideoInvitationRegistry {
    private final Clock clock;
    private final Map<String, Invitation> invitations = new HashMap<>();

    public record Invitation(String id, Integer doctorUserId, Integer patientId, Integer patientUserId,
            String doctorName, String roomName, Instant invitationExpiresAt, Instant roomExpiresAt,
            VideoInvitationStatus status) {
        @Override public String toString() { return "Invitation[redacted]"; }
    }

    public synchronized Invitation create(Integer doctorUserId, Integer patientId, Integer patientUserId, String doctorName) {
        prune();
        if (invitations.size() >= 1000) throw new ApiException(ErrorCode.VIDEO_CALL_CAPACITY);
        for (var invitation : invitations.values()) {
            if (invitation.status() == PENDING && (invitation.doctorUserId().equals(doctorUserId)
                    || invitation.patientUserId().equals(patientUserId))) throw new ApiException(ErrorCode.VIDEO_CALL_BUSY);
        }
        var now = clock.instant();
        var invitation = new Invitation(UUID.randomUUID().toString(), doctorUserId, patientId, patientUserId,
                doctorName, "ecare-" + UUID.randomUUID().toString().replace("-", ""),
                now.plusSeconds(60), now.plusSeconds(7200), PENDING);
        invitations.put(invitation.id(), invitation);
        return invitation;
    }

    public synchronized Invitation require(String id, Integer actorId) {
        prune();
        var invitation = invitations.get(id);
        if (invitation == null) throw new ApiException(ErrorCode.NOT_FOUND);
        if (!invitation.doctorUserId().equals(actorId) && !invitation.patientUserId().equals(actorId))
            throw new ApiException(ErrorCode.FORBIDDEN);
        return invitation;
    }

    public synchronized Invitation incoming(Integer patientUserId) {
        prune();
        return invitations.values().stream()
                .filter(i -> i.patientUserId().equals(patientUserId) && i.status() == PENDING)
                .findFirst().orElse(null);
    }

    /** Persist the acceptance audit before exposing the transition, under the same monitor. */
    public synchronized Invitation accept(String id, Integer actorId, Runnable beforeAccept) {
        var invitation = require(id, actorId);
        if (!invitation.patientUserId().equals(actorId)) throw new ApiException(ErrorCode.FORBIDDEN);
        if (invitation.status() == ACCEPTED) return invitation;
        pending(invitation);
        beforeAccept.run();
        return saveStatus(invitation, ACCEPTED);
    }

    public synchronized Invitation decline(String id, Integer actorId) {
        var invitation = require(id, actorId);
        if (!invitation.patientUserId().equals(actorId)) throw new ApiException(ErrorCode.FORBIDDEN);
        if (invitation.status() == DECLINED) return invitation;
        pending(invitation);
        return saveStatus(invitation, DECLINED);
    }

    public synchronized Invitation cancel(String id, Integer actorId) {
        var invitation = require(id, actorId);
        if (!invitation.doctorUserId().equals(actorId)) throw new ApiException(ErrorCode.FORBIDDEN);
        if (invitation.status() == CANCELLED) return invitation;
        pending(invitation);
        return saveStatus(invitation, CANCELLED);
    }

    @Scheduled(fixedDelay = 60000)
    public synchronized void prune() {
        var now = clock.instant();
        invitations.values().removeIf(i -> !now.isBefore(i.roomExpiresAt()));
        invitations.replaceAll((id, i) -> i.status() == PENDING && !now.isBefore(i.invitationExpiresAt())
                ? withStatus(i, EXPIRED) : i);
    }

    private void pending(Invitation invitation) {
        if (invitation.status() != PENDING) throw new ApiException(ErrorCode.VIDEO_CALL_EXPIRED);
    }

    private Invitation saveStatus(Invitation invitation, VideoInvitationStatus status) {
        var updated = withStatus(invitation, status);
        invitations.put(updated.id(), updated);
        return updated;
    }

    private Invitation withStatus(Invitation i, VideoInvitationStatus status) {
        return new Invitation(i.id(), i.doctorUserId(), i.patientId(), i.patientUserId(), i.doctorName(),
                i.roomName(), i.invitationExpiresAt(), i.roomExpiresAt(), status);
    }
}
