package com.ecare.backend.dto.audit;

import com.ecare.backend.entity.UserRole;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Everything the audit log screen can filter on. Every field is optional. action may list several codes (comma).
 * patient: code, name or phone of the patient whose data the entry touches.
 * accountId: entries done by this account or done to it (lock, unlock, update...).
 * after: only entries from this moment on (for "what did the account do after it was unlocked").
 * notResponsibleOnly: only readings by a doctor who is not the patient's responsible doctor.
 */
public record AuditLogFilter(
        UserRole role,
        String action,
        LocalDate from,
        LocalDate to,
        LocalDateTime after,
        String q,
        String patient,
        Integer accountId,
        String ip,
        boolean notResponsibleOnly) {

    public static AuditLogFilter simple(UserRole role, String action, LocalDate from, LocalDate to, String q) {
        return new AuditLogFilter(role, action, from, to, null, q, null, null, null, false);
    }
}
