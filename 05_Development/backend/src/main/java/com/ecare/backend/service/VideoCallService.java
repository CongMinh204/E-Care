package com.ecare.backend.service;

import com.ecare.backend.config.JitsiProperties;
import com.ecare.backend.dto.call.*;
import com.ecare.backend.entity.*;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import static com.ecare.backend.dto.call.VideoInvitationStatus.*;

@Service
@RequiredArgsConstructor
public class VideoCallService {
    private final PatientAccessService access;
    private final PatientRepository patients;
    private final UserRepository users;
    private final VideoInvitationRegistry registry;
    private final JitsiProperties jitsi;
    private final AuditLogService audit;

    public VideoInvitationResponse start(CurrentActor actor, Integer patientId) {
        var patient = access.findPatientOrThrow(patientId);
        access.requireResponsibleDoctor(actor, patient);
        var doctor = activeUser(actor.userId(), UserRole.DOCTOR);
        activeUser(patient.getUserId(), UserRole.ELDERLY);
        synchronized (registry) {
            var invitation = registry.create(actor.userId(), patientId, patient.getUserId(), doctor.getFullName());
            try {
                audit.record(actor.userId(), "VIDEO_INVITATION_CREATE", "Patient", patientId.longValue(), invitation.id(), actor.ipAddress());
                return response(invitation, actor);
            } catch (RuntimeException ex) {
                try { registry.cancel(invitation.id(), actor.userId()); }
                catch (ApiException ignored) { /* Expiry may have already released the reservation. */ }
                throw ex;
            }
        }
    }

    public VideoInvitationResponse incoming(CurrentActor actor) {
        requireElderly(actor);
        patients.findByUserId(actor.userId()).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
        synchronized (registry) {
            var invitation = registry.incoming(actor.userId());
            if (invitation == null) return null;
            recheck(invitation);
            return response(invitation, actor);
        }
    }

    public VideoInvitationResponse get(CurrentActor actor, String id) {
        synchronized (registry) {
            var invitation = registry.require(id, actor.userId());
            recheck(invitation);
            return response(invitation, actor);
        }
    }

    public VideoInvitationResponse accept(CurrentActor actor, String id) {
        requireElderly(actor);
        synchronized (registry) {
            var invitation = registry.require(id, actor.userId());
            recheck(invitation);
            var accepted = registry.accept(id, actor.userId(), () -> audit.record(actor.userId(),
                    "VIDEO_INVITATION_ACCEPT", "Patient", invitation.patientId().longValue(), id, actor.ipAddress()));
            return response(accepted, actor);
        }
    }

    public VideoInvitationResponse decline(CurrentActor actor, String id) {
        requireElderly(actor);
        return response(registry.decline(id, actor.userId()), actor);
    }

    public VideoInvitationResponse cancel(CurrentActor actor, String id) {
        return response(registry.cancel(id, actor.userId()), actor);
    }

    private VideoInvitationResponse response(VideoInvitationRegistry.Invitation i, CurrentActor actor) {
        boolean showRoom = i.status() == ACCEPTED || (i.status() == PENDING && i.doctorUserId().equals(actor.userId()));
        return new VideoInvitationResponse(i.id(), i.patientId(), i.doctorName(), i.status(),
                i.invitationExpiresAt(), i.roomExpiresAt(), showRoom ? jitsi.baseUrl() + "/" + i.roomName() : null);
    }

    private void recheck(VideoInvitationRegistry.Invitation invitation) {
        activeUser(invitation.doctorUserId(), UserRole.DOCTOR);
        activeUser(invitation.patientUserId(), UserRole.ELDERLY);
        var patient = access.findPatientOrThrow(invitation.patientId());
        if (!patient.getUserId().equals(invitation.patientUserId())) throw new ApiException(ErrorCode.FORBIDDEN);
        access.requireResponsibleDoctor(new CurrentActor(invitation.doctorUserId(), "Doctor", null), patient);
    }

    private void requireElderly(CurrentActor actor) {
        if (!actor.isElderly()) throw new ApiException(ErrorCode.FORBIDDEN);
        activeUser(actor.userId(), UserRole.ELDERLY);
    }

    private User activeUser(Integer userId, UserRole role) {
        var user = users.findById(userId).orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN));
        if (user.getRole() != role || user.getStatus() != UserStatus.Active) throw new ApiException(ErrorCode.FORBIDDEN);
        return user;
    }
}
