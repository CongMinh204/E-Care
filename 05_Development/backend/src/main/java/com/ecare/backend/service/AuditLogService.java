package com.ecare.backend.service;

import com.ecare.backend.entity.AuditLog;
import com.ecare.backend.repository.AuditLogRepository;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Writes entries to the system audit log (AuditLog). */
@Service
@RequiredArgsConstructor
public class AuditLogService {

    public static final String LOGIN = "LOGIN";
    public static final String LOGIN_FAILED = "LOGIN_FAILED";
    public static final String LOGOUT = "LOGOUT";
    public static final String PROFILE_UPDATE = "PROFILE_UPDATE";
    public static final String ACCOUNT_CREATE = "ACCOUNT_CREATE";
    public static final String ACCOUNT_REGISTER = "ACCOUNT_REGISTER";
    public static final String ACCOUNT_UPDATE = "ACCOUNT_UPDATE";
    public static final String ACCOUNT_LOCK = "ACCOUNT_LOCK";
    public static final String ACCOUNT_UNLOCK = "ACCOUNT_UNLOCK";
    public static final String PASSWORD_RESET_REQUEST = "PASSWORD_RESET_REQUEST";
    public static final String PASSWORD_RESET = "PASSWORD_RESET";
    public static final String PASSWORD_RESET_FAILED = "PASSWORD_RESET_FAILED";

    /** Reading medical data is logged once per this many minutes for the same person and target (BR-21). */
    public static final int VIEW_REPEAT_MINUTES = 5;
    /** Action codes that start with this prefix are "viewed something" entries. */
    private static final String VIEW_PREFIX = "VIEW_";

    public static final String VIEW_VITALS = "VIEW_VITALS";
    public static final String VIEW_ALERTS = "VIEW_ALERTS";
    public static final String VIEW_SYMPTOM_REPORTS = "VIEW_SYMPTOM_REPORTS";

    private final AuditLogRepository auditLogRepository;

    /**
     * Saves one entry in its own transaction, so it is kept even when the caller
     * fails afterwards
     * (for example a failed login that ends with an error response).
     * A "VIEW_" entry is skipped when the same person viewed the same target in the last few minutes, so a screen
     * that reloads itself does not fill the log.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Integer actorUserId, String actionType, String targetEntity, Long targetId,
            String details, String ipAddress) {
        if (actionType.startsWith(VIEW_PREFIX) && auditLogRepository.existsRecent(actorUserId, actionType,
                targetEntity, targetId, LocalDateTime.now().minusMinutes(VIEW_REPEAT_MINUTES))) {
            return;
        }
        recordInTransaction(actorUserId, actionType, targetEntity, targetId, details, ipAddress);
    }

    /** Successful mutations must roll back their audit entry together with their data change. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordInTransaction(Integer actorUserId, String actionType, String targetEntity, Long targetId,
                                    String details, String ipAddress) {
        LocalDateTime now = LocalDateTime.now();
        AuditLog entry = new AuditLog();
        entry.setActorUserId(actorUserId);
        entry.setActionType(actionType);
        entry.setTargetEntity(targetEntity);
        entry.setTargetId(targetId);
        entry.setDetails(details);
        entry.setIpAddress(ipAddress);
        entry.setCreatedAt(now);
        auditLogRepository.save(entry);
    }
}
