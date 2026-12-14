package com.ecare.backend.service;

import com.ecare.backend.config.JitsiProperties;
import com.ecare.backend.dto.call.VideoInvitationStatus;
import com.ecare.backend.entity.*;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class VideoCallServiceTest {
    private final PatientAccessService access = mock(PatientAccessService.class);
    private final PatientRepository patients = mock(PatientRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final AuditLogService audit = mock(AuditLogService.class);
    private final Clock clock = mock(Clock.class);
    private final VideoInvitationRegistry registry = new VideoInvitationRegistry(clock);
    private final VideoCallService service = new VideoCallService(access, patients, users, registry,
            new JitsiProperties("https://meet.jit.si"), audit);
    private final CurrentActor doctor = new CurrentActor(1, "Doctor", "127.0.0.1");
    private final CurrentActor elderly = new CurrentActor(2, "Elderly", "127.0.0.1");
    private final Patient patient = Patient.builder().patientId(10).userId(2).responsibleDoctorId(100).status("Active").build();

    @BeforeEach void setup() {
        when(clock.instant()).thenReturn(Instant.parse("2026-12-14T10:00:00Z"));
        when(access.findPatientOrThrow(10)).thenReturn(patient);
        when(access.requireResponsibleDoctor(any(), eq(patient))).thenReturn(100);
        when(users.findById(1)).thenReturn(Optional.of(user(1, UserRole.DOCTOR)));
        when(users.findById(2)).thenReturn(Optional.of(user(2, UserRole.ELDERLY)));
        when(patients.findByUserId(2)).thenReturn(Optional.of(patient));
    }

    @Test void invitationDisclosesRoomOnlyToDoctorAndAcceptingPatient() {
        var invitation = service.start(doctor, 10);
        assertTrue(invitation.roomUrl().matches("https://meet[.]jit[.]si/ecare-[a-f0-9]{32}"));
        assertEquals("Doctor", service.incoming(elderly).doctorName());
        assertNull(service.incoming(elderly).roomUrl());
        assertNull(service.get(elderly, invitation.invitationId()).roomUrl());
        var accepted = service.accept(elderly, invitation.invitationId());
        assertEquals(invitation.roomUrl(), accepted.roomUrl());
        assertEquals(accepted.roomUrl(), service.accept(elderly, invitation.invitationId()).roomUrl());
        assertNull(service.incoming(elderly));
        verify(audit, times(1)).record(eq(2), eq("VIDEO_INVITATION_ACCEPT"), eq("Patient"), eq(10L), eq(invitation.invitationId()), any());
    }

    @Test void reassignmentBlocksAcceptAndReopening() {
        var invitation = service.start(doctor, 10);
        doThrow(new ApiException(ErrorCode.FORBIDDEN)).when(access).requireResponsibleDoctor(any(), eq(patient));
        assertThrows(ApiException.class, () -> service.accept(elderly, invitation.invitationId()));
        assertThrows(ApiException.class, () -> service.get(doctor, invitation.invitationId()));
    }

    @Test void lockedAccountsAndWrongRolesCannotReceiveOrReopen() {
        var invitation = service.start(doctor, 10);
        users.findById(2).orElseThrow().setStatus(UserStatus.Locked);
        assertThrows(ApiException.class, () -> service.accept(elderly, invitation.invitationId()));
        assertThrows(ApiException.class, () -> service.incoming(doctor));
        assertThrows(ApiException.class, () -> service.get(doctor, invitation.invitationId()));
    }

    @Test void failedCreationAuditReleasesPendingReservation() {
        doThrow(new IllegalStateException("audit failed")).when(audit).record(any(), any(), any(), any(), any(), any());
        assertThrows(IllegalStateException.class, () -> service.start(doctor, 10));
        assertNull(registry.incoming(2));
        reset(audit);
        assertNotNull(service.start(doctor, 10));
    }

    @Test void auditFailureAfterExpiryIsNotMaskedByCleanup() {
        doAnswer(invocation -> {
            when(clock.instant()).thenReturn(Instant.parse("2026-12-14T10:01:00Z"));
            throw new IllegalStateException("audit failed");
        }).when(audit).record(any(), any(), any(), any(), any(), any());
        assertThrows(IllegalStateException.class, () -> service.start(doctor, 10));
        assertNull(registry.incoming(2));
    }

    @Test void failedAcceptAuditLeavesInvitationPending() {
        var invitation = service.start(doctor, 10);
        doThrow(new IllegalStateException("audit failed")).when(audit).record(eq(2), any(), any(), any(), any(), any());
        assertThrows(IllegalStateException.class, () -> service.accept(elderly, invitation.invitationId()));
        assertEquals(VideoInvitationStatus.PENDING, service.incoming(elderly).status());
        assertNull(service.get(elderly, invitation.invitationId()).roomUrl());
    }

    @Test void terminalStatesDoNotDiscloseLinksAndForeignActorsAreForbidden() {
        var invitation = service.start(doctor, 10);
        assertEquals(ErrorCode.FORBIDDEN, assertThrows(ApiException.class, () -> service.get(
                new CurrentActor(99, "Elderly", "127.0.0.1"), invitation.invitationId())).getErrorCode());
        assertNull(service.decline(elderly, invitation.invitationId()).roomUrl());
        assertNull(service.get(doctor, invitation.invitationId()).roomUrl());
    }

    @Test void configurationRejectsUnsafeOriginsWithoutEchoingCredentials() {
        for (String origin : List.of("http://meet.jit.si", "https://user:password@example.com", "https://example.com/path",
                "https://example.com?x=1", "https://example.com#x", "javascript:alert(1)", "https://example.com/")) {
            var error = assertThrows(IllegalArgumentException.class, () -> new JitsiProperties(origin));
            assertFalse(error.getMessage().contains(origin));
        }
        assertEquals("https://meet.example.com:8443", new JitsiProperties("https://meet.example.com:8443").baseUrl());
    }

    private User user(int id, UserRole role) {
        var user = new User(); user.setUserId(id); user.setRole(role); user.setStatus(UserStatus.Active);
        user.setFullName(role == UserRole.DOCTOR ? "Doctor" : "Patient"); return user;
    }
}
