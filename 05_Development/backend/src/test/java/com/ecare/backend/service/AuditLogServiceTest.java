package com.ecare.backend.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.entity.AuditLog;
import com.ecare.backend.repository.AuditLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AuditLogServiceTest {

    private AuditLogRepository repository;
    private AuditLogService service;

    @BeforeEach
    void setUp() {
        repository = mock(AuditLogRepository.class);
        service = new AuditLogService(repository);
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
}
