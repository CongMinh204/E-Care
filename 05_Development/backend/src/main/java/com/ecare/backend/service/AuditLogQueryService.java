package com.ecare.backend.service;

import com.ecare.backend.dto.audit.AuditLogFilter;
import com.ecare.backend.dto.audit.AuditLogPageResponse;
import com.ecare.backend.dto.audit.AuditLogRow;
import com.ecare.backend.dto.audit.FailedLoginSummary;
import com.ecare.backend.entity.AuditLog;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AuditLogRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC-51 View Audit Log (mock-up AD_NhatKy): read-only search and export for the Administrator. */
@Service
@RequiredArgsConstructor
public class AuditLogQueryService {

    public static final String SUCCESS = "SUCCESS";
    public static final String FAILED = "FAILED";
    /** An export holds at most this many lines. */
    static final int EXPORT_LIMIT = 5000;
    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> FAILED_ACTIONS = Set.of(
            AuditLogService.LOGIN_FAILED, AuditLogService.PASSWORD_RESET_FAILED);
    /** Failures inside this many minutes ... */
    static final int WINDOW_MINUTES = 5;
    /** ... that make a group look like password guessing. */
    static final int SUSPICIOUS_FAILURES = 5;
    /** LIKE pattern for the mark that the AuditLogService adds to a reading by a doctor who is not responsible. */
    private static final String NOT_RESPONSIBLE_PATTERN = "%\\[NOT\\_RESPONSIBLE]%";
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");

    private final AuditLogRepository auditLogRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public AuditLogPageResponse search(AuditLogFilter filter, Integer page, Integer size) {
        int pageNumber = page == null || page < 0 ? 0 : page;
        int pageSize = size == null || size < 1 ? 20 : Math.min(size, MAX_PAGE_SIZE);
        Page<Object[]> found = query(filter, PageRequest.of(pageNumber, pageSize));
        return new AuditLogPageResponse(toRows(found.getContent()), found.getNumber(), found.getSize(),
                found.getTotalElements(), found.getTotalPages());
    }

    /** CSV (UTF-8 with a byte order mark, so Excel reads the accents) of the lines the filter matches. */
    @Transactional(readOnly = true)
    public byte[] exportCsv(AuditLogFilter filter) {
        List<AuditLogRow> rows = toRows(query(filter, PageRequest.of(0, EXPORT_LIMIT)).getContent());
        StringBuilder csv = new StringBuilder("\uFEFF");
        csv.append("Thời điểm,Người dùng,Số điện thoại,Vai trò,Hành động,Đối tượng,Bệnh nhân,Kết quả,Chi tiết,IP\r\n");
        for (AuditLogRow r : rows) {
            String target = r.targetLabel() != null ? r.targetLabel()
                    : r.targetEntity() + (r.targetId() != null ? " #" + r.targetId() : "");
            csv.append(String.join(",",
                    cell(r.createdAt().format(TIME)), cell(actorNameOf(r)), cell(r.actorPhone()),
                    cell(r.actorRole() == null ? "" : r.actorRole().getDbValue()), cell(r.actionType()),
                    cell(target), cell(r.patientLabel()), cell(r.result()),
                    cell(r.details()), cell(r.ipAddress()))).append("\r\n");
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String actorNameOf(AuditLogRow r) {
        return r.actorName() != null ? r.actorName()
                : "Không có tài khoản" + (r.attemptedIdentifier() != null ? " (" + r.attemptedIdentifier() + ")" : "");
    }

    @Transactional(readOnly = true)
    public List<String> listActions(UserRole role) {
        return auditLogRepository.findActionTypes(role);
    }

    /** SUCCESS or FAILED, worked out from the action code (the table has no result column). */
    static String resultOf(String actionType) {
        return FAILED_ACTIONS.contains(actionType) ? FAILED : SUCCESS;
    }

    private Page<Object[]> query(AuditLogFilter f, PageRequest pageRequest) {
        if (f.from() != null && f.to() != null && f.from().isAfter(f.to())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "from date must be before or equal to to date");
        }
        LocalDateTime start = f.from() != null ? f.from().atStartOfDay() : LocalDateTime.of(2000, 1, 1, 0, 0);
        if (f.after() != null && f.after().isAfter(start)) {
            start = f.after();
        }
        LocalDateTime end = f.to() != null ? f.to().plusDays(1).atStartOfDay() : LocalDateTime.of(2999, 1, 1, 0, 0);
        // "action" may hold several codes separated by commas.
        List<String> actionCodes = f.action() == null ? List.of() : java.util.Arrays.stream(f.action().split(","))
                .map(String::trim).filter(c -> !c.isEmpty()).toList();
        String ipFilter = f.ip() == null || f.ip().isBlank() ? null : f.ip().trim();

        String patientPattern = ListSearch.likePattern(f.patient());
        boolean filterPatient = patientPattern != null;
        List<Integer> patientIds = filterPatient ? patientRepository.findIdsBySearch(patientPattern) : List.of();
        if (filterPatient && patientIds.isEmpty()) {
            return Page.empty(pageRequest);
        }
        if (!filterPatient) {
            patientIds = List.of(-1);
        }
        Long accountLong = f.accountId() == null ? null : f.accountId().longValue();
        String notResponsible = f.notResponsibleOnly() ? NOT_RESPONSIBLE_PATTERN : null;
        return auditLogRepository.search(f.role(), !actionCodes.isEmpty(), actionCodes.isEmpty() ? List.of("-") : actionCodes,
                start, end, filterPatient, patientIds,
                f.accountId(), accountLong, ipFilter, notResponsible, ListSearch.likePattern(f.q()), pageRequest);
    }

    private List<AuditLogRow> toRows(List<Object[]> found) {
        // Patients named by the lines (the target or the patient the entry touches): one query for all of them.
        Set<Integer> patientIds = new java.util.HashSet<>();
        for (Object[] r : found) {
            AuditLog a = (AuditLog) r[0];
            if (a.getPatientId() != null) {
                patientIds.add(a.getPatientId());
            }
            if ("Patient".equals(a.getTargetEntity()) && a.getTargetId() != null) {
                patientIds.add(a.getTargetId().intValue());
            }
        }
        Map<Integer, String> patientLabels = new HashMap<>();
        if (!patientIds.isEmpty()) {
            List<Patient> patients = patientRepository.findAllById(patientIds);
            Map<Integer, User> users = userRepository
                    .findAllById(patients.stream().map(Patient::getUserId).toList()).stream()
                    .collect(Collectors.toMap(User::getUserId, u -> u));
            for (Patient p : patients) {
                User user = users.get(p.getUserId());
                patientLabels.put(p.getPatientId(),
                        p.getPatientCode() + (user != null ? " · " + user.getFullName() : ""));
            }
        }
        return found.stream().map(r -> {
            AuditLog a = (AuditLog) r[0];
            User u = (User) r[1];
            String label = "Patient".equals(a.getTargetEntity()) && a.getTargetId() != null
                    ? patientLabels.get(a.getTargetId().intValue()) : null;
            String patientLabel = a.getPatientId() == null ? null : patientLabels.get(a.getPatientId());
            boolean notResponsible = a.getDetails() != null
                    && a.getDetails().contains(AuditLogService.NOT_RESPONSIBLE_MARK);
            return new AuditLogRow(a.getLogId(), a.getCreatedAt(),
                    u == null ? null : u.getFullName(), u == null ? null : u.getPhone(),
                    u == null ? null : u.getRole(),
                    a.getActionType(), a.getTargetEntity(), a.getTargetId(), label, resultOf(a.getActionType()),
                    a.getDetails(), a.getIpAddress(), a.getAttemptedIdentifier(), a.getPatientId(), patientLabel,
                    notResponsible);
        }).toList();
    }

    /**
     * Failed logins of a period grouped by account (or typed identifier) and by IP. A group is suspicious when
     * it reaches SUSPICIOUS_FAILURES failures inside the window.
     */
    @Transactional(readOnly = true)
    public FailedLoginSummary failedLogins(LocalDate from, LocalDate to) {
        LocalDateTime start = from != null ? from.atStartOfDay() : LocalDate.now().minusDays(7).atStartOfDay();
        LocalDateTime end = to != null ? to.plusDays(1).atStartOfDay() : LocalDate.now().plusDays(1).atStartOfDay();
        List<Object[]> rows = auditLogRepository.findFailedLogins(start, end, PageRequest.of(0, EXPORT_LIMIT));

        Map<String, List<AuditLog>> byAccount = new LinkedHashMap<>();
        Map<String, User> accountUsers = new HashMap<>();
        Map<String, List<AuditLog>> byIp = new LinkedHashMap<>();
        for (Object[] r : rows) {
            AuditLog a = (AuditLog) r[0];
            User u = (User) r[1];
            String key = a.getActorUserId() != null ? "#" + a.getActorUserId() : "?" + a.getAttemptedIdentifier();
            byAccount.computeIfAbsent(key, k -> new ArrayList<>()).add(a);
            if (u != null) {
                accountUsers.put(key, u);
            }
            byIp.computeIfAbsent(a.getIpAddress() == null ? "" : a.getIpAddress(), k -> new ArrayList<>()).add(a);
        }

        Set<Integer> knownIds = accountUsers.values().stream().map(User::getUserId).collect(Collectors.toSet());
        Map<Integer, List<AuditLog>> logins = knownIds.isEmpty() ? Map.of()
                : auditLogRepository.findLogins(knownIds, start, end).stream()
                        .collect(Collectors.groupingBy(AuditLog::getActorUserId));

        List<FailedLoginSummary.ByAccount> accounts = new ArrayList<>();
        byAccount.forEach((key, list) -> {
            User u = accountUsers.get(key);
            LocalDateTime last = list.get(list.size() - 1).getCreatedAt();
            AuditLog loginAfter = u == null ? null : logins.getOrDefault(u.getUserId(), List.of()).stream()
                    .filter(l -> l.getCreatedAt().isAfter(last)).findFirst().orElse(null);
            int max = maxInWindow(list);
            accounts.add(new FailedLoginSummary.ByAccount(
                    u == null ? null : u.getUserId(),
                    u == null ? list.get(0).getAttemptedIdentifier() : u.getFullName() + " · " + u.getPhone(),
                    u != null, list.size(), max,
                    list.stream().map(AuditLog::getIpAddress).filter(java.util.Objects::nonNull)
                            .collect(Collectors.toCollection(LinkedHashSet::new)).stream().toList(),
                    list.get(0).getCreatedAt(), last,
                    loginAfter == null ? null : loginAfter.getCreatedAt(),
                    loginAfter == null ? null : loginAfter.getIpAddress(),
                    max >= SUSPICIOUS_FAILURES));
        });
        accounts.sort(Comparator.comparingInt(FailedLoginSummary.ByAccount::maxInWindow).reversed()
                .thenComparing(FailedLoginSummary.ByAccount::lastAt, Comparator.reverseOrder()));

        List<FailedLoginSummary.ByIp> ips = new ArrayList<>();
        byIp.forEach((ip, list) -> {
            int distinct = (int) list.stream()
                    .map(a -> a.getActorUserId() != null ? "#" + a.getActorUserId() : "?" + a.getAttemptedIdentifier())
                    .distinct().count();
            int max = maxInWindow(list);
            ips.add(new FailedLoginSummary.ByIp(ip, list.size(), distinct, max,
                    list.get(list.size() - 1).getCreatedAt(), max >= SUSPICIOUS_FAILURES));
        });
        ips.sort(Comparator.comparingInt(FailedLoginSummary.ByIp::maxInWindow).reversed()
                .thenComparing(FailedLoginSummary.ByIp::lastAt, Comparator.reverseOrder()));
        return new FailedLoginSummary(accounts, ips, WINDOW_MINUTES);
    }

    /** The most entries inside any WINDOW_MINUTES minutes. The list is sorted by time, oldest first. */
    static int maxInWindow(List<AuditLog> list) {
        int best = 0;
        int startIndex = 0;
        for (int i = 0; i < list.size(); i++) {
            while (list.get(i).getCreatedAt().minusMinutes(WINDOW_MINUTES).isAfter(list.get(startIndex).getCreatedAt())) {
                startIndex++;
            }
            best = Math.max(best, i - startIndex + 1);
        }
        return best;
    }

    /** One CSV cell in quotes. A text that Excel could read as a formula gets a leading apostrophe. */
    static String cell(String text) {
        String value = text == null ? "" : text;
        if (!value.isEmpty() && "=+-@".indexOf(value.charAt(0)) >= 0) {
            value = "'" + value;
        }
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }
}
