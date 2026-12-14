package com.ecare.backend.dto.audit;

import com.ecare.backend.entity.UserRole;
import java.time.LocalDateTime;

/**
 * One line of the audit log screen (AD_NhatKy). result is SUCCESS or FAILED. targetLabel names the patient when the
 * target is a patient (code and name), otherwise it is null. actorName/actorPhone/actorRole are null when the login
 * name matched no account (then attemptedIdentifier holds the masked text). patientLabel names the patient the
 * entry touches. notResponsible: a doctor who is not responsible read the patient's data (BR-21).
 */
public record AuditLogRow(
        Long logId,
        LocalDateTime createdAt,
        String actorName,
        String actorPhone,
        UserRole actorRole,
        String actionType,
        String targetEntity,
        Long targetId,
        String targetLabel,
        String result,
        String details,
        String ipAddress,
        String attemptedIdentifier,
        Integer patientId,
        String patientLabel,
        boolean notResponsible) {
}
