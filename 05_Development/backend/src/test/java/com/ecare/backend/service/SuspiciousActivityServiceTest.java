package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.audit.AuditLogPageResponse;
import com.ecare.backend.dto.audit.AuditLogRow;
import com.ecare.backend.dto.statistics.SuspiciousActivityResponse;
import com.ecare.backend.entity.AuditLog;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.repository.AuditLogRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class SuspiciousActivityServiceTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 15);
    private static final LocalDateTime NOON = DAY.atTime(12, 0);

    private AuditLogRepository auditLogRepository;
    private AuditLogQueryService queryService;
    private UserRepository userRepository;
    private SuspiciousActivityService service;
    private long nextLogId;

    @BeforeEach
    void setUp() {
        auditLogRepository = mock(AuditLogRepository.class);
        queryService = mock(AuditLogQueryService.class);
        userRepository = mock(UserRepository.class);
        service = new SuspiciousActivityService(auditLogRepository, queryService, userRepository);
        nextLogId = 100;
        when(auditLogRepository.findFailedLogins(any(), any(), any())).thenReturn(List.of());
        when(auditLogRepository.findLogins(anyCollection(), any(), any())).thenReturn(List.of());
        when(queryService.search(any(), anyInt(), anyInt()))
                .thenReturn(new AuditLogPageResponse(List.of(), 0, 100, 0, 0));
    }

    private User user(int id, String name, UserRole role) {
        User user = new User();
        user.setUserId(id);
        user.setFullName(name);
        user.setPhone("09000000" + id);
        user.setRole(role);
        return user;
    }

    private Object[] failure(Integer accountId, String typed, String ip, LocalDateTime at, User user) {
        AuditLog log = new AuditLog();
        log.setLogId(nextLogId++);
        log.setActorUserId(accountId);
        log.setAttemptedIdentifier(typed);
        log.setActionType(AuditLogService.LOGIN_FAILED);
        log.setIpAddress(ip);
        log.setCreatedAt(at);
        return new Object[] {log, user};
    }

    private List<Object[]> failures(int count, Integer accountId, String typed, String ip, User user) {
        List<Object[]> rows = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            rows.add(failure(accountId, typed, ip, NOON.plusMinutes(i), user));
        }
        return rows;
    }

    private AuditLogRow change(long logId, String action, String entity, Long targetId, String patientLabel) {
        return new AuditLogRow(logId, NOON, "Quản trị viên", "0900000001", UserRole.ADMINISTRATOR, action, entity,
                targetId, null, "SUCCESS", "details of " + action, "10.0.0.1", null, null, patientLabel, false);
    }

    private SuspiciousActivityResponse.Category category(SuspiciousActivityResponse r, String key) {
        return r.categories().stream().filter(c -> c.key().equals(key)).findFirst().orElseThrow();
    }

    @Test
    void fiveFailuresInFiveMinutesIsPasswordGuessingButFourIsNot() {
        User nga = user(7, "Hoàng Thị Nga", UserRole.STAFF);
        List<Object[]> rows = new ArrayList<>(failures(5, 7, null, "203.0.113.77", nga));
        rows.addAll(failures(4, 8, null, "198.51.100.1", user(8, "Four Fails", UserRole.DOCTOR)));
        when(auditLogRepository.findFailedLogins(any(), any(), any())).thenReturn(rows);

        SuspiciousActivityResponse report = service.report(DAY, DAY);

        assertThat(category(report, SuspiciousActivityService.PASSWORD_GUESSING).count()).isEqualTo(1);
        var found = report.cases().get(0);
        assertThat(found.category()).isEqualTo(SuspiciousActivityService.PASSWORD_GUESSING);
        assertThat(found.subjectName()).isEqualTo("Hoàng Thị Nga");
        assertThat(found.subjectRole()).isEqualTo(UserRole.STAFF);
        assertThat(found.knownAccount()).isTrue();
        assertThat(found.count()).isEqualTo(5);
        assertThat(found.logText()).isEqualTo("LOGIN_FAILED x5");
        assertThat(found.loggedInAfter()).isFalse();
    }

    @Test
    void unknownAccountAndLoginAfterTheFailuresAreShown() {
        User lan = user(9, "Trần Thị Lan", UserRole.DOCTOR);
        List<Object[]> rows = new ArrayList<>(failures(6, null, "0900***001", "198.51.100.5", null));
        rows.addAll(failures(5, 9, null, "203.0.113.24", lan));
        when(auditLogRepository.findFailedLogins(any(), any(), any())).thenReturn(rows);
        AuditLog login = new AuditLog();
        login.setActorUserId(9);
        login.setActionType(AuditLogService.LOGIN);
        login.setCreatedAt(NOON.plusHours(1));
        when(auditLogRepository.findLogins(anyCollection(), any(), any())).thenReturn(List.of(login));

        SuspiciousActivityResponse report = service.report(DAY, DAY);

        var unknown = report.cases().stream().filter(c -> !c.knownAccount()).findFirst().orElseThrow();
        assertThat(unknown.subjectName()).isEqualTo("0900***001");
        assertThat(unknown.accountId()).isNull();
        var known = report.cases().stream().filter(c -> c.knownAccount()).findFirst().orElseThrow();
        assertThat(known.loggedInAfter()).isTrue();
    }

    @Test
    void oneIpFailingAgainstThreeAccountsInTheWindowIsListed() {
        List<Object[]> rows = new ArrayList<>();
        rows.add(failure(1, null, "203.0.113.9", NOON, user(1, "A", UserRole.DOCTOR)));
        rows.add(failure(2, null, "203.0.113.9", NOON.plusMinutes(1), user(2, "B", UserRole.DOCTOR)));
        rows.add(failure(3, null, "203.0.113.9", NOON.plusMinutes(2), user(3, "C", UserRole.DOCTOR)));
        // two accounts only from another IP, and three accounts a day apart from a third IP
        rows.add(failure(1, null, "203.0.113.10", NOON, user(1, "A", UserRole.DOCTOR)));
        rows.add(failure(2, null, "203.0.113.10", NOON.plusMinutes(1), user(2, "B", UserRole.DOCTOR)));
        rows.add(failure(1, null, "203.0.113.11", NOON, user(1, "A", UserRole.DOCTOR)));
        rows.add(failure(2, null, "203.0.113.11", NOON.plusHours(5), user(2, "B", UserRole.DOCTOR)));
        rows.add(failure(3, null, "203.0.113.11", NOON.plusHours(9), user(3, "C", UserRole.DOCTOR)));
        rows.sort(java.util.Comparator.comparing(r -> ((AuditLog) r[0]).getCreatedAt()));
        when(auditLogRepository.findFailedLogins(any(), any(), any())).thenReturn(rows);

        SuspiciousActivityResponse report = service.report(DAY, DAY);

        assertThat(category(report, SuspiciousActivityService.IP_MANY_ACCOUNTS).count()).isEqualTo(1);
        var ip = report.cases().stream().filter(c -> c.category().equals(SuspiciousActivityService.IP_MANY_ACCOUNTS))
                .findFirst().orElseThrow();
        assertThat(ip.ip()).isEqualTo("203.0.113.9");
        assertThat(ip.distinctAccounts()).isEqualTo(3);
    }

    @Test
    void changesAreCountedAndNameTheAccountTheyTouch() {
        User target = user(11, "BS Thu Nghiem", UserRole.DOCTOR);
        when(userRepository.findAllById(any())).thenReturn(List.of(target));
        when(queryService.search(any(), anyInt(), anyInt())).thenAnswer(inv -> {
            String actions = inv.<com.ecare.backend.dto.audit.AuditLogFilter>getArgument(0).action();
            if (actions.contains(AuditLogService.ACCOUNT_LOCK)) {
                return new AuditLogPageResponse(List.of(
                        change(1, AuditLogService.ACCOUNT_LOCK, "User", 11L, null),
                        change(2, AuditLogService.ACCOUNT_UNLOCK, "User", 11L, null)), 0, 100, 2, 1);
            }
            if (actions.contains(AuditLogService.ACCOUNT_PASSWORD_RESET)) {
                return new AuditLogPageResponse(List.of(
                        change(3, AuditLogService.ACCOUNT_PASSWORD_RESET, "User", 11L, null)), 0, 100, 1, 1);
            }
            return new AuditLogPageResponse(List.of(
                    change(4, AuditLogService.RESPONSIBLE_DOCTOR_CHANGE, "Patient", 4L, "BN000016 · Cong minh")),
                    0, 100, 1, 1);
        });

        SuspiciousActivityResponse report = service.report(DAY, DAY);

        assertThat(category(report, SuspiciousActivityService.ACCOUNT_LOCK_CHANGE).count()).isEqualTo(2);
        assertThat(category(report, SuspiciousActivityService.PASSWORD_RESET).count()).isEqualTo(1);
        assertThat(category(report, SuspiciousActivityService.DOCTOR_CHANGE).count()).isEqualTo(1);
        assertThat(category(report, SuspiciousActivityService.ACCOUNT_LOCK_CHANGE).kind())
                .isEqualTo(SuspiciousActivityService.CHANGE);
        assertThat(category(report, SuspiciousActivityService.PASSWORD_GUESSING).kind())
                .isEqualTo(SuspiciousActivityService.SUSPICIOUS);
        assertThat(report.total()).isEqualTo(4);
        var lock = report.cases().stream().filter(c -> c.logId() == 1L).findFirst().orElseThrow();
        assertThat(lock.subjectName()).isEqualTo("BS Thu Nghiem");
        assertThat(lock.accountId()).isEqualTo(11);
        assertThat(lock.actorName()).isEqualTo("Quản trị viên");
        var doctorChange = report.cases().stream().filter(c -> c.logId() == 4L).findFirst().orElseThrow();
        assertThat(doctorChange.patientLabel()).isEqualTo("BN000016 · Cong minh");
        assertThat(doctorChange.accountId()).isNull();
    }

    @Test
    void emptyPeriodGivesZeroCasesAndWrongRangeIsRefused() {
        SuspiciousActivityResponse report = service.report(DAY, DAY);
        assertThat(report.total()).isZero();
        assertThat(report.categories()).hasSize(5);

        assertThatThrownBy(() -> service.report(DAY, DAY.minusDays(1))).isInstanceOf(ApiException.class);
    }
}
