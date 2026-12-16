package com.ecare.backend.service;

import com.ecare.backend.dto.audit.AuditLogFilter;
import com.ecare.backend.dto.audit.AuditLogRow;
import com.ecare.backend.dto.statistics.SuspiciousActivityResponse;
import com.ecare.backend.dto.statistics.SuspiciousActivityResponse.Case;
import com.ecare.backend.dto.statistics.SuspiciousActivityResponse.Category;
import com.ecare.backend.entity.AuditLog;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AuditLogRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-50 View System Statistics (Administrator): the unusual events of a period, read from the audit log.
 * It only shows them: nothing is locked or sent automatically.
 */
@Service
@RequiredArgsConstructor
public class SuspiciousActivityService {

    public static final String PASSWORD_GUESSING = "PASSWORD_GUESSING";
    public static final String IP_MANY_ACCOUNTS = "IP_MANY_ACCOUNTS";
    public static final String ACCOUNT_LOCK_CHANGE = "ACCOUNT_LOCK_CHANGE";
    public static final String PASSWORD_RESET = "PASSWORD_RESET";
    public static final String DOCTOR_CHANGE = "DOCTOR_CHANGE";
    public static final String SUSPICIOUS = "SUSPICIOUS";
    public static final String CHANGE = "CHANGE";

    /** One IP that fails against this many different accounts inside the window looks like a password spray. */
    static final int IP_DISTINCT_ACCOUNTS = 3;
    /** The newest cases listed for each kind of change. */
    private static final int CHANGE_LIMIT = 100;
    private static final int READ_LIMIT = AuditLogQueryService.EXPORT_LIMIT;

    private final AuditLogRepository auditLogRepository;
    private final AuditLogQueryService queryService;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public SuspiciousActivityResponse report(LocalDate from, LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.now();
        LocalDate start = from != null ? from : end.minusDays(7);
        if (start.isAfter(end)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "from date must be before or equal to to date");
        }

        List<Case> passwordGuessing = new ArrayList<>();
        List<Case> ipCases = new ArrayList<>();
        failedLoginCases(start, end, passwordGuessing, ipCases);
        ChangeCases locks = changeCases(ACCOUNT_LOCK_CHANGE,
                AuditLogService.ACCOUNT_LOCK + "," + AuditLogService.ACCOUNT_UNLOCK, start, end);
        ChangeCases resets = changeCases(PASSWORD_RESET, AuditLogService.ACCOUNT_PASSWORD_RESET, start, end);
        ChangeCases doctors = changeCases(DOCTOR_CHANGE, AuditLogService.RESPONSIBLE_DOCTOR_CHANGE, start, end);

        List<Category> categories = List.of(
                new Category(PASSWORD_GUESSING, SUSPICIOUS, passwordGuessing.size()),
                new Category(IP_MANY_ACCOUNTS, SUSPICIOUS, ipCases.size()),
                new Category(ACCOUNT_LOCK_CHANGE, CHANGE, locks.total()),
                new Category(PASSWORD_RESET, CHANGE, resets.total()),
                new Category(DOCTOR_CHANGE, CHANGE, doctors.total()));

        List<Case> cases = new ArrayList<>();
        cases.addAll(passwordGuessing);
        cases.addAll(ipCases);
        cases.addAll(locks.cases());
        cases.addAll(resets.cases());
        cases.addAll(doctors.cases());
        int total = categories.stream().mapToInt(Category::count).sum();
        return new SuspiciousActivityResponse(start, end, total, categories, cases);
    }

    /** Password guessing per account and one-IP-many-accounts, both from the failed logins of the period. */
    private void failedLoginCases(LocalDate from, LocalDate to, List<Case> guessing, List<Case> ips) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.plusDays(1).atStartOfDay();
        List<Object[]> rows = auditLogRepository.findFailedLogins(start, end, PageRequest.of(0, READ_LIMIT));

        Map<String, List<AuditLog>> byAccount = new LinkedHashMap<>();
        Map<String, User> users = new HashMap<>();
        Map<String, List<AuditLog>> byIp = new LinkedHashMap<>();
        for (Object[] r : rows) {
            AuditLog a = (AuditLog) r[0];
            User u = (User) r[1];
            String key = accountKey(a);
            byAccount.computeIfAbsent(key, k -> new ArrayList<>()).add(a);
            if (u != null) {
                users.put(key, u);
            }
            byIp.computeIfAbsent(a.getIpAddress() == null ? "" : a.getIpAddress(), k -> new ArrayList<>()).add(a);
        }

        Set<Integer> knownIds = users.values().stream().map(User::getUserId).collect(Collectors.toSet());
        Map<Integer, List<AuditLog>> logins = knownIds.isEmpty() ? Map.of()
                : auditLogRepository.findLogins(knownIds, start, end).stream()
                        .collect(Collectors.groupingBy(AuditLog::getActorUserId));

        byAccount.forEach((key, list) -> {
            int max = AuditLogQueryService.maxInWindow(list);
            if (max < AuditLogQueryService.SUSPICIOUS_FAILURES) {
                return;
            }
            AuditLog last = list.get(list.size() - 1);
            User u = users.get(key);
            boolean loggedIn = u != null && logins.getOrDefault(u.getUserId(), List.of()).stream()
                    .anyMatch(l -> l.getCreatedAt().isAfter(last.getCreatedAt()));
            guessing.add(new Case(PASSWORD_GUESSING, last.getCreatedAt(), last.getLogId(),
                    AuditLogService.LOGIN_FAILED, null, null,
                    u == null ? null : u.getUserId(),
                    u == null ? last.getAttemptedIdentifier() : u.getFullName(),
                    u == null ? null : u.getPhone(), u == null ? null : u.getRole(), u != null, null,
                    last.getIpAddress(), max, AuditLogQueryService.WINDOW_MINUTES, null, loggedIn,
                    AuditLogService.LOGIN_FAILED + " x" + max));
        });

        byIp.forEach((ip, list) -> {
            int distinct = maxDistinctAccountsInWindow(list);
            if (ip.isEmpty() || distinct < IP_DISTINCT_ACCOUNTS) {
                return;
            }
            AuditLog last = list.get(list.size() - 1);
            ips.add(new Case(IP_MANY_ACCOUNTS, last.getCreatedAt(), last.getLogId(),
                    AuditLogService.LOGIN_FAILED, null, null, null, null, null, null, false, null,
                    ip, list.size(), AuditLogQueryService.WINDOW_MINUTES, distinct, false,
                    AuditLogService.LOGIN_FAILED + " x" + list.size()));
        });
        guessing.sort(Comparator.comparing(Case::at).reversed());
        ips.sort(Comparator.comparing(Case::at).reversed());
    }

    private record ChangeCases(int total, List<Case> cases) {
    }

    /** The newest entries of these action codes. total counts all of them, cases lists the newest ones. */
    private ChangeCases changeCases(String category, String actions, LocalDate from, LocalDate to) {
        var page = queryService.search(
                AuditLogFilter.simple(null, actions, from, to, null), 0, CHANGE_LIMIT);
        List<AuditLogRow> rows = page.items();
        Set<Long> targetIds = rows.stream().filter(r -> "User".equals(r.targetEntity()))
                .map(AuditLogRow::targetId).filter(Objects::nonNull).collect(Collectors.toCollection(HashSet::new));
        Map<Long, User> users = new HashMap<>();
        if (!targetIds.isEmpty()) {
            userRepository.findAllById(targetIds.stream().map(Long::intValue).toList())
                    .forEach(u -> users.put(u.getUserId().longValue(), u));
        }
        List<Case> cases = rows.stream().map(r -> {
            User subject = "User".equals(r.targetEntity()) && r.targetId() != null ? users.get(r.targetId()) : null;
            return new Case(category, r.createdAt(), r.logId(), r.actionType(), r.actorName(), r.actorRole(),
                    subject == null ? null : subject.getUserId(),
                    subject == null ? null : subject.getFullName(),
                    subject == null ? null : subject.getPhone(),
                    subject == null ? null : subject.getRole(), subject != null,
                    DOCTOR_CHANGE.equals(category) ? r.patientLabel() : null,
                    r.ipAddress(), null, null, null, false, r.details());
        }).toList();
        return new ChangeCases((int) page.totalElements(), cases);
    }

    private static String accountKey(AuditLog a) {
        return a.getActorUserId() != null ? "#" + a.getActorUserId() : "?" + a.getAttemptedIdentifier();
    }

    /** The most different accounts failed against inside any window. The list is sorted by time, oldest first. */
    static int maxDistinctAccountsInWindow(List<AuditLog> list) {
        int best = 0;
        int startIndex = 0;
        for (int i = 0; i < list.size(); i++) {
            while (list.get(i).getCreatedAt().minusMinutes(AuditLogQueryService.WINDOW_MINUTES)
                    .isAfter(list.get(startIndex).getCreatedAt())) {
                startIndex++;
            }
            Set<String> accounts = new HashSet<>();
            for (int j = startIndex; j <= i; j++) {
                accounts.add(accountKey(list.get(j)));
            }
            best = Math.max(best, accounts.size());
        }
        return best;
    }
}
