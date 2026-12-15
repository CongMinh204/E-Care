package com.ecare.backend.dto.audit;

import java.time.LocalDateTime;
import java.util.List;

/** Failed logins grouped by account and by IP, to spot password guessing (UC-51). */
public record FailedLoginSummary(List<ByAccount> accounts, List<ByIp> ips, int windowMinutes) {

    /**
     * One account (or one typed identifier when there is no such account). maxInWindow is the most failures
     * seen inside any window of windowMinutes. loginAfterAt/loginAfterIp: a successful login of this account
     * after its last failure, if there is one.
     */
    public record ByAccount(Integer accountId, String label, boolean knownAccount, long failures, int maxInWindow,
            List<String> ips, LocalDateTime firstAt, LocalDateTime lastAt, LocalDateTime loginAfterAt,
            String loginAfterIp, boolean suspicious) {
    }

    /** One IP address: how many failures, against how many different accounts. */
    public record ByIp(String ip, long failures, int distinctAccounts, int maxInWindow, LocalDateTime lastAt,
            boolean suspicious) {
    }
}
