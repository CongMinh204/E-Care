package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.audit.AuditLogPageResponse;
import com.ecare.backend.entity.AuditLog;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.repository.AuditLogRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

class AuditLogQueryServiceTest {

    private AuditLogRepository auditLogRepository;
    private PatientRepository patientRepository;
    private UserRepository userRepository;
    private AuditLogQueryService service;

    @BeforeEach
    void setUp() {
        auditLogRepository = mock(AuditLogRepository.class);
        patientRepository = mock(PatientRepository.class);
        userRepository = mock(UserRepository.class);
        service = new AuditLogQueryService(auditLogRepository, patientRepository, userRepository);
    }

    private User user(int id, String name, UserRole role) {
        User user = new User();
        user.setUserId(id);
        user.setFullName(name);
        user.setPhone("09000000" + id);
        user.setRole(role);
        return user;
    }

    private AuditLog entry(long id, int actor, String action, String entity, Long targetId, String details) {
        AuditLog log = new AuditLog();
        log.setLogId(id);
        log.setActorUserId(actor);
        log.setActionType(action);
        log.setTargetEntity(entity);
        log.setTargetId(targetId);
        log.setDetails(details);
        log.setCreatedAt(LocalDateTime.of(2026, 12, 10, 9, 5, 0));
        return log;
    }

    private void found(Object[]... rows) {
        when(auditLogRepository.search(any(), any(), any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(rows), PageRequest.of(0, 20), rows.length));
    }

    @Test
    void resultIsFailedOnlyForFailedActions() {
        assertThat(AuditLogQueryService.resultOf("LOGIN_FAILED")).isEqualTo("FAILED");
        assertThat(AuditLogQueryService.resultOf("PASSWORD_RESET_FAILED")).isEqualTo("FAILED");
        assertThat(AuditLogQueryService.resultOf("LOGIN")).isEqualTo("SUCCESS");
        assertThat(AuditLogQueryService.resultOf("VIEW_MEDICAL_RECORD")).isEqualTo("SUCCESS");
    }

    @Test
    void rowsCarryThePersonAndNameThePatient() {
        found(new Object[] {entry(1, 7, "VIEW_VITALS", "Patient", 5L, "Viewed live vital signs"),
                user(7, "BS. Quan", UserRole.DOCTOR)},
                new Object[] {entry(2, 8, "LOGIN_FAILED", "User", 8L, null), user(8, "Lan", UserRole.ELDERLY)});
        Patient patient = Patient.builder().patientId(5).userId(20).patientCode("BN000005").build();
        when(patientRepository.findAllById(any())).thenReturn(List.of(patient));
        when(userRepository.findAllById(any())).thenReturn(List.of(user(20, "Nguyen Thi Lan", UserRole.ELDERLY)));

        AuditLogPageResponse page = service.search(null, null, null, null, null, 0, 20);

        assertThat(page.totalElements()).isEqualTo(2);
        assertThat(page.items().get(0).targetLabel()).isEqualTo("BN000005 · Nguyen Thi Lan");
        assertThat(page.items().get(0).actorRole()).isEqualTo(UserRole.DOCTOR);
        assertThat(page.items().get(0).result()).isEqualTo("SUCCESS");
        assertThat(page.items().get(1).result()).isEqualTo("FAILED");
        assertThat(page.items().get(1).targetLabel()).isNull();
    }

    @Test
    void reversedDatesAreRefused() {
        assertThatThrownBy(() -> service.search(null, null, LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 1),
                null, 0, 20)).isInstanceOf(ApiException.class);
    }

    @Test
    void csvHasBomHeaderQuotesAndNoFormulas() {
        found(new Object[] {entry(1, 7, "VIEW_VITALS", "Patient", null, "=cmd \"x\""),
                user(7, "BS. Quan", UserRole.DOCTOR)});

        String csv = new String(service.exportCsv(null, null, null, null, null), StandardCharsets.UTF_8);

        assertThat(csv).startsWith("﻿Thời điểm,");
        assertThat(csv).contains("\"BS. Quan\"").contains("\"Doctor\"");
        assertThat(csv).contains("\"'=cmd \"\"x\"\"\""); // formula start is defused and quotes are doubled
    }
}
