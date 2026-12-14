package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.audit.AuditLogFilter;
import com.ecare.backend.dto.audit.AuditLogPageResponse;
import com.ecare.backend.dto.audit.FailedLoginSummary;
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
        when(auditLogRepository.search(any(), anyBoolean(), any(), any(), any(), anyBoolean(), any(), any(), any(),
                any(), any(), any(), any()))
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

        AuditLogPageResponse page = service.search(AuditLogFilter.simple(null, null, null, null, null), 0, 20);

        assertThat(page.totalElements()).isEqualTo(2);
        assertThat(page.items().get(0).targetLabel()).isEqualTo("BN000005 · Nguyen Thi Lan");
        assertThat(page.items().get(0).actorRole()).isEqualTo(UserRole.DOCTOR);
        assertThat(page.items().get(0).result()).isEqualTo("SUCCESS");
        assertThat(page.items().get(1).result()).isEqualTo("FAILED");
        assertThat(page.items().get(1).targetLabel()).isNull();
    }

    @Test
    void reversedDatesAreRefused() {
        assertThatThrownBy(() -> service.search(AuditLogFilter.simple(null, null, LocalDate.of(2026, 12, 10),
                LocalDate.of(2026, 12, 1), null), 0, 20)).isInstanceOf(ApiException.class);
    }

    @Test
    void csvHasBomHeaderQuotesAndNoFormulas() {
        found(new Object[] {entry(1, 7, "VIEW_VITALS", "Patient", null, "=cmd \"x\""),
                user(7, "BS. Quan", UserRole.DOCTOR)});

        String csv = new String(service.exportCsv(AuditLogFilter.simple(null, null, null, null, null)), StandardCharsets.UTF_8);

        assertThat(csv).startsWith("﻿Thời điểm,");
        assertThat(csv).contains("\"BS. Quan\"").contains("\"Doctor\"");
        assertThat(csv).contains("\"'=cmd \"\"x\"\"\""); // formula start is defused and quotes are doubled
    }

    @Test
    void failedLoginWithoutAccountHasNoActorAndShowsTheMaskedText() {
        AuditLog failed = entry(3, 0, "LOGIN_FAILED", "User", null, "Unknown account");
        failed.setActorUserId(null);
        failed.setAttemptedIdentifier("0900***001");
        found(new Object[] {failed, null});

        AuditLogPageResponse page = service.search(AuditLogFilter.simple(null, null, null, null, null), 0, 20);

        assertThat(page.items().get(0).actorName()).isNull();
        assertThat(page.items().get(0).attemptedIdentifier()).isEqualTo("0900***001");
        assertThat(page.items().get(0).result()).isEqualTo("FAILED");
    }

    @Test
    void readingByANotResponsibleDoctorIsFlaggedAndNamesThePatient() {
        AuditLog view = entry(4, 7, "VIEW_MEDICAL_RECORD", "MedicalRecord", 9L,
                "Viewed medical record " + AuditLogService.NOT_RESPONSIBLE_MARK);
        view.setPatientId(5);
        found(new Object[] {view, user(7, "BS. Quan", UserRole.DOCTOR)});
        Patient patient = Patient.builder().patientId(5).userId(20).patientCode("BN000005").build();
        when(patientRepository.findAllById(any())).thenReturn(List.of(patient));
        when(userRepository.findAllById(any())).thenReturn(List.of(user(20, "Nguyen Thi Lan", UserRole.ELDERLY)));

        AuditLogPageResponse page = service.search(AuditLogFilter.simple(null, null, null, null, null), 0, 20);

        assertThat(page.items().get(0).notResponsible()).isTrue();
        assertThat(page.items().get(0).patientLabel()).isEqualTo("BN000005 · Nguyen Thi Lan");
    }

    @Test
    void patientFilterWithoutAnyMatchingPatientReturnsNothing() {
        when(patientRepository.findIdsBySearch(any())).thenReturn(List.of());
        AuditLogFilter filter = new AuditLogFilter(null, null, null, null, null, null, "zzz", null, null, false);

        AuditLogPageResponse page = service.search(filter, 0, 20);

        assertThat(page.totalElements()).isZero();
        assertThat(page.items()).isEmpty();
    }

    @Test
    void failedLoginsAreGroupedAndGuessingIsSuspicious() {
        LocalDateTime t0 = LocalDateTime.of(2026, 12, 10, 9, 0, 0);
        List<Object[]> rows = new java.util.ArrayList<>();
        User doctor = user(7, "BS. Quan", UserRole.DOCTOR);
        for (int i = 0; i < 6; i++) { // six failures in two minutes against one doctor, from one IP
            AuditLog a = entry(i, 7, "LOGIN_FAILED", "User", 7L, "Wrong password");
            a.setCreatedAt(t0.plusSeconds(i * 20L));
            a.setIpAddress("10.0.0.9");
            rows.add(new Object[] {a, doctor});
        }
        AuditLog stranger = entry(20, 0, "LOGIN_FAILED", "User", null, "Unknown account");
        stranger.setActorUserId(null);
        stranger.setAttemptedIdentifier("0911***222");
        stranger.setCreatedAt(t0.plusMinutes(30));
        stranger.setIpAddress("10.0.0.9");
        rows.add(new Object[] {stranger, null});
        when(auditLogRepository.findFailedLogins(any(), any(), any())).thenReturn(rows);
        AuditLog login = entry(30, 7, "LOGIN", "User", 7L, "Login");
        login.setCreatedAt(t0.plusMinutes(10));
        login.setIpAddress("203.0.113.5");
        when(auditLogRepository.findLogins(any(), any(), any())).thenReturn(List.of(login));

        FailedLoginSummary summary = service.failedLogins(LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 10));

        FailedLoginSummary.ByAccount doctorGroup = summary.accounts().get(0);
        assertThat(doctorGroup.accountId()).isEqualTo(7);
        assertThat(doctorGroup.failures()).isEqualTo(6);
        assertThat(doctorGroup.maxInWindow()).isEqualTo(6);
        assertThat(doctorGroup.suspicious()).isTrue();
        assertThat(doctorGroup.loginAfterIp()).isEqualTo("203.0.113.5");
        assertThat(summary.accounts().get(1).knownAccount()).isFalse();
        FailedLoginSummary.ByIp ip = summary.ips().get(0);
        assertThat(ip.failures()).isEqualTo(7);
        assertThat(ip.distinctAccounts()).isEqualTo(2);
    }

    @Test
    void actionListIsAskedForTheChosenRole() {
        when(auditLogRepository.findActionTypes(UserRole.DOCTOR)).thenReturn(List.of("LOGIN", "VIEW_VITALS"));

        assertThat(service.listActions(UserRole.DOCTOR)).containsExactly("LOGIN", "VIEW_VITALS");
    }
}
