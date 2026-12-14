package com.ecare.backend.service;

import com.ecare.backend.dto.audit.AuditLogPageResponse;
import com.ecare.backend.dto.audit.AuditLogRow;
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
import java.util.HashMap;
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
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");

    private final AuditLogRepository auditLogRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public AuditLogPageResponse search(UserRole role, String action, LocalDate from, LocalDate to, String q,
            Integer page, Integer size) {
        int pageNumber = page == null || page < 0 ? 0 : page;
        int pageSize = size == null || size < 1 ? 20 : Math.min(size, MAX_PAGE_SIZE);
        Page<Object[]> found = query(role, action, from, to, q, PageRequest.of(pageNumber, pageSize));
        return new AuditLogPageResponse(toRows(found.getContent()), found.getNumber(), found.getSize(),
                found.getTotalElements(), found.getTotalPages());
    }

    /** CSV (UTF-8 with a byte order mark, so Excel reads the accents) of the lines the filter matches. */
    @Transactional(readOnly = true)
    public byte[] exportCsv(UserRole role, String action, LocalDate from, LocalDate to, String q) {
        List<AuditLogRow> rows = toRows(query(role, action, from, to, q, PageRequest.of(0, EXPORT_LIMIT)).getContent());
        StringBuilder csv = new StringBuilder("﻿");
        csv.append("Thời điểm,Người dùng,Số điện thoại,Vai trò,Hành động,Đối tượng,Kết quả,Chi tiết,IP\r\n");
        for (AuditLogRow r : rows) {
            String target = r.targetLabel() != null ? r.targetLabel()
                    : r.targetEntity() + (r.targetId() != null ? " #" + r.targetId() : "");
            csv.append(String.join(",",
                    cell(r.createdAt().format(TIME)), cell(r.actorName()), cell(r.actorPhone()),
                    cell(r.actorRole().getDbValue()), cell(r.actionType()), cell(target), cell(r.result()),
                    cell(r.details()), cell(r.ipAddress()))).append("\r\n");
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    @Transactional(readOnly = true)
    public List<String> listActions() {
        return auditLogRepository.findActionTypes();
    }

    /** SUCCESS or FAILED, worked out from the action code (the table has no result column). */
    static String resultOf(String actionType) {
        return FAILED_ACTIONS.contains(actionType) ? FAILED : SUCCESS;
    }

    private Page<Object[]> query(UserRole role, String action, LocalDate from, LocalDate to, String q,
            PageRequest pageRequest) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "from date must be before or equal to to date");
        }
        LocalDateTime start = from != null ? from.atStartOfDay() : LocalDateTime.of(2000, 1, 1, 0, 0);
        LocalDateTime end = to != null ? to.plusDays(1).atStartOfDay() : LocalDateTime.of(2999, 1, 1, 0, 0);
        String actionFilter = action == null || action.isBlank() ? null : action.trim();
        return auditLogRepository.search(role, actionFilter, start, end, ListSearch.likePattern(q), pageRequest);
    }

    private List<AuditLogRow> toRows(List<Object[]> found) {
        // Patients named by the lines: one query for all of them.
        Set<Integer> patientIds = found.stream()
                .map(r -> (AuditLog) r[0])
                .filter(a -> "Patient".equals(a.getTargetEntity()) && a.getTargetId() != null)
                .map(a -> a.getTargetId().intValue())
                .collect(Collectors.toSet());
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
            return new AuditLogRow(a.getLogId(), a.getCreatedAt(), u.getFullName(), u.getPhone(), u.getRole(),
                    a.getActionType(), a.getTargetEntity(), a.getTargetId(), label, resultOf(a.getActionType()),
                    a.getDetails(), a.getIpAddress());
        }).toList();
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
