package com.ecare.backend.dto.statistics;

import com.ecare.backend.entity.UserRole;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Admin statistics screen (UC-50, AD_ThongKe): the unusual events of a period taken from the audit log.
 * Five signs: PASSWORD_GUESSING and IP_MANY_ACCOUNTS (kind SUSPICIOUS) and ACCOUNT_LOCK_CHANGE, PASSWORD_RESET and
 * DOCTOR_CHANGE (kind CHANGE). The screen writes the sentences, this only carries the facts.
 */
public record SuspiciousActivityResponse(
        LocalDate from,
        LocalDate to,
        int total,
        List<Category> categories,
        List<Case> cases) {

    /** One column of the chart: how many cases the sign has in the period. */
    public record Category(String key, String kind, int count) {
    }

    /**
     * One case. count/windowMinutes: failures inside the window (password guessing, IP). distinctAccounts: the
     * accounts one IP tried. actor*: who did a change. subject*: the account the case is about (accountId is null
     * when the typed name matched no account, or the case is about a patient). logId is the audit entry to open.
     */
    public record Case(
            String category,
            LocalDateTime at,
            Long logId,
            String action,
            String actorName,
            UserRole actorRole,
            Integer accountId,
            String subjectName,
            String subjectPhone,
            UserRole subjectRole,
            boolean knownAccount,
            String patientLabel,
            String ip,
            Integer count,
            Integer windowMinutes,
            Integer distinctAccounts,
            boolean loggedInAfter,
            String logText) {
    }
}
