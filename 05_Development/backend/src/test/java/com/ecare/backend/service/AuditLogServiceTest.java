package com.ecare.backend.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.entity.AuditLog;
import com.ecare.backend.repository.AuditLogRepository;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AuditLogServiceTest {

    private AuditLogRepository repository;
    private AuditPatientResolver resolver;
    private AuditLogService service;

    @BeforeEach
    void setUp() {
        repository = mock(AuditLogRepository.class);
        resolver = mock(AuditPatientResolver.class);
        service = new AuditLogService(repository, resolver);
    }

    @Test
    void firstViewIsSaved() {
        when(repository.existsRecent(eq(1), eq("VIEW_VITALS"), eq("Patient"), eq(5L), any())).thenReturn(false);
        service.record(1, "VIEW_VITALS", "Patient", 5L, "Viewed", "127.0.0.1");
        verify(repository).save(any(AuditLog.class));
    }

    @Test
    void sameViewAgainWithinFiveMinutesIsSkipped() {
        when(repository.existsRecent(eq(1), eq("VIEW_VITALS"), eq("Patient"), eq(5L), any())).thenReturn(true);
        service.record(1, "VIEW_VITALS", "Patient", 5L, "Viewed", "127.0.0.1");
        verify(repository, never()).save(any(AuditLog.class));
    }

    @Test
    void otherActionsAreAlwaysSaved() {
        // Not a "VIEW_" action: no repeat check at all (a failed login must never be dropped).
        service.record(1, "LOGIN_FAILED", "User", 1L, null, "127.0.0.1");
        verify(repository, never()).existsRecent(any(), any(), any(), any(), any());
        verify(repository).save(any(AuditLog.class));
    }

    @Test
    void patientTargetFillsThePatientWithoutALookup() {
        service.record(1, "UPDATE_PATIENT", "Patient", 5L, "x", "127.0.0.1");
        verify(repository).save(argThat(e -> Integer.valueOf(5).equals(e.getPatientId())));
        verify(resolver, never()).patientOf(any(), any());
    }

    @Test
    void viewOfARecordLooksUpThePatient() {
        when(resolver.patientOf("MedicalRecord", 9L)).thenReturn(Optional.of(5));
        service.record(1, "VIEW_MEDICAL_RECORD", "MedicalRecord", 9L, "Viewed", "127.0.0.1");
        verify(repository).save(argThat(e -> Integer.valueOf(5).equals(e.getPatientId())));
    }

    @Test
    void writeOnARecordDoesNotLookUpAndUsesTheGivenPatient() {
        service.record(1, "UPDATE_PRESCRIPTION", "Prescription", 9L, 5, "changed", "127.0.0.1");
        verify(resolver, never()).patientOf(any(), any());
        verify(repository).save(argThat(e -> Integer.valueOf(5).equals(e.getPatientId())));
    }

    @Test
    void viewByADoctorWhoIsNotResponsibleGetsTheMark() {
        when(resolver.patientOf("Patient", 5L)).thenReturn(Optional.of(5));
        when(resolver.isDoctorNotResponsible(eq(1), eq(5))).thenReturn(true);
        service.record(1, "VIEW_PATIENT_PROFILE", "Patient", 5L, "Viewed profile", "127.0.0.1");
        verify(repository).save(argThat(e -> e.getDetails().contains(AuditLogService.NOT_RESPONSIBLE_MARK)));
    }

    @Test
    void unknownLoginIsSavedWithoutActorAndWithMaskedText() {
        service.recordUnknownLogin("0900000001", "Unknown account", "10.0.0.9");
        verify(repository).save(argThat(e -> e.getActorUserId() == null
                && "0900***001".equals(e.getAttemptedIdentifier())
                && AuditLogService.LOGIN_FAILED.equals(e.getActionType())
                && "10.0.0.9".equals(e.getIpAddress())));
    }

    @Test
    void identifiersAreMasked() {
        org.assertj.core.api.Assertions.assertThat(AuditLogService.maskIdentifier("0900000001")).isEqualTo("0900***001");
        org.assertj.core.api.Assertions.assertThat(AuditLogService.maskIdentifier("lan@mail.com")).isEqualTo("la***@mail.com");
        org.assertj.core.api.Assertions.assertThat(AuditLogService.maskIdentifier("123")).isEqualTo("***");
    }
}
