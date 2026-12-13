package com.ecare.backend.service;

import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CallServiceTest {
    private final PatientAccessService access = mock(PatientAccessService.class);
    private final PatientRepository patients = mock(PatientRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final Clock clock = mock(Clock.class);
    private final CurrentActor doctor = new CurrentActor(43, "Doctor", null);
    private final CurrentActor elderly = new CurrentActor(71, "Elderly", null);

    @Test
    void expiredInvitationCannotBeClaimedBeforeScheduledCleanup() {
        var calls = new CallService(access, patients, users, clock, "test", UUID.randomUUID().toString());
        var patient = Patient.builder().patientId(8).userId(71).responsibleDoctorId(3).build();
        var user = new User();
        user.setUserId(71);
        user.setRole(UserRole.ELDERLY);
        user.setStatus(UserStatus.Active);
        when(access.findPatientOrThrow(8)).thenReturn(patient);
        when(users.findById(71)).thenReturn(Optional.of(user));
        var now = Instant.now();
        when(clock.instant()).thenReturn(now);
        String caller = calls.start(doctor, 8).userId();
        when(clock.instant()).thenReturn(now.plusSeconds(60));
        assertEquals(ErrorCode.FORBIDDEN, assertThrows(ApiException.class,
                () -> calls.claim(elderly, caller)).getErrorCode());
    }

    @Test
    void missingConfigurationDisablesVoiceWithoutBreakingStartup() {
        var calls = new CallService(access, patients, users, clock, "", "");
        when(patients.findByUserId(71)).thenReturn(Optional.of(new Patient()));
        assertEquals(ErrorCode.CALL_UNAVAILABLE, assertThrows(ApiException.class,
                () -> calls.receive(elderly)).getErrorCode());
    }
}
