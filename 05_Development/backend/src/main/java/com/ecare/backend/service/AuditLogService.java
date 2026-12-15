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
    public static final String ACCOUNT_PASSWORD_RESET = "ACCOUNT_PASSWORD_RESET";
    public static final String PASSWORD_RESET_REQUEST = "PASSWORD_RESET_REQUEST";
    public static final String PASSWORD_RESET = "PASSWORD_RESET";
    public static final String PASSWORD_RESET_FAILED = "PASSWORD_RESET_FAILED";

    /** Reading medical data is logged once per this many minutes for the same person and target (BR-21). */
    public static final int VIEW_REPEAT_MINUTES = 5;
    /** Action codes that start with this prefix are "viewed something" entries. */
    private static final String VIEW_PREFIX = "VIEW_";

    /** Added to the details of a "VIEW_" entry when a doctor who is not responsible read the patient's data. */
    public static final String NOT_RESPONSIBLE_MARK = "[NOT_RESPONSIBLE]";
    public static final String RESPONSIBLE_DOCTOR_CHANGE = "RESPONSIBLE_DOCTOR_CHANGE";

    public static final String VIEW_VITALS = "VIEW_VITALS";
    public static final String VIEW_ALERTS = "VIEW_ALERTS";
    public static final String VIEW_SYMPTOM_REPORTS = "VIEW_SYMPTOM_REPORTS";

    private final AuditLogRepository auditLogRepository;
    private final AuditPatientResolver patientResolver;

    /**
     * Saves one entry in its own transaction, so it is kept even when the caller fails afterwards
     * (for example a failed login that ends with an error response).
     * The patient is taken from the target: a Patient target, or (for VIEW_ entries) the patient of the record.
     * Writes on other records must use the overload with patientId.
     * A "VIEW_" entry is skipped when the same person viewed the same target in the last few minutes, so a screen
     * that reloads itself does not fill the log.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Integer actorUserId, String actionType, String targetEntity, Long targetId,
            String details, String ipAddress) {
        Integer patientId = null;
        if ("Patient".equals(targetEntity) && targetId != null) {
            patientId = targetId.intValue();
        } else if (actionType.startsWith(VIEW_PREFIX)) {
            // Only reading entries look the patient up: a write entry is saved while the caller's own
            // transaction still holds its locks, so it must pass the patient with the overload below.
            patientId = patientResolver.patientOf(targetEntity, targetId).orElse(null);
        }
        save(actorUserId, actionType, targetEntity, targetId, patientId, details, ipAddress);
    }

    /** Same as {@link #record} with the patient given by the caller (no lookup). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Integer actorUserId, String actionType, String targetEntity, Long targetId,
            Integer patientId, String details, String ipAddress) {
        save(actorUserId, actionType, targetEntity, targetId, patientId, details, ipAddress);
    }

    /**
     * Successful mutations must roll back their audit entry together with their data change, so this joins the
     * caller's transaction. The patient is taken from the target (the same session sees the new data).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordInTransaction(Integer actorUserId, String actionType, String targetEntity, Long targetId,
            String details, String ipAddress) {
        Integer patientId = "Patient".equals(targetEntity) && targetId != null
                ? Integer.valueOf(targetId.intValue())
                : patientResolver.patientOf(targetEntity, targetId).orElse(null);
        save(actorUserId, actionType, targetEntity, targetId, patientId, details, ipAddress);
    }

    /** Same as above with the patient given by the caller. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordInTransaction(Integer actorUserId, String actionType, String targetEntity, Long targetId,
            Integer patientId, String details, String ipAddress) {
        save(actorUserId, actionType, targetEntity, targetId, patientId, details, ipAddress);
    }

    /** A login with a phone/email that matches no account. The typed value is masked before it is kept. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordUnknownLogin(String identifier, String details, String ipAddress) {
        AuditLog entry = new AuditLog();
        entry.setActionType(LOGIN_FAILED);
        entry.setTargetEntity("User");
        entry.setAttemptedIdentifier(maskIdentifier(identifier));
        entry.setDetails(details);
        entry.setIpAddress(ipAddress);
        entry.setCreatedAt(LocalDateTime.now());
        auditLogRepository.save(entry);
    }

    /** "0900000001" -> "0900***001", "abc@mail.com" -> "ab***@mail.com". */
    static String maskIdentifier(String identifier) {
        String value = identifier == null ? "" : identifier.trim();
        int at = value.indexOf('@');
        if (at > 0) {
            return value.substring(0, Math.min(2, at)) + "***" + value.substring(at);
        }
        if (value.length() <= 6) {
            return "***";
        }
        return value.substring(0, 4) + "***" + value.substring(value.length() - 3);
    }

    private void save(Integer actorUserId, String actionType, String targetEntity, Long targetId,
            Integer patientId, String details, String ipAddress) {
        LocalDateTime now = LocalDateTime.now();
        boolean isView = actionType.startsWith(VIEW_PREFIX);
        if (isView && auditLogRepository.existsRecent(
                actorUserId, actionType, targetEntity, targetId, now.minusMinutes(VIEW_REPEAT_MINUTES))) {
            return;
        }
        String text = details;
        if (isView && patientResolver.isDoctorNotResponsible(actorUserId, patientId)) {
            text = (details == null ? "" : details + " ") + NOT_RESPONSIBLE_MARK;
        }
        AuditLog entry = new AuditLog();
        entry.setActorUserId(actorUserId);
        entry.setActionType(actionType);
        entry.setTargetEntity(targetEntity);
        entry.setTargetId(targetId);
        entry.setPatientId(patientId);
        entry.setDetails(text);
        entry.setIpAddress(ipAddress);
        entry.setCreatedAt(now);
        auditLogRepository.save(entry);
    }
}
