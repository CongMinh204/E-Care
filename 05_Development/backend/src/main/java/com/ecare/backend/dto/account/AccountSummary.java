package com.ecare.backend.dto.account;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;

/** One account. In the list the CCCD is masked; the detail of one account shows it in full. */
public record AccountSummary(Integer userId, String fullName, String phone, String email, String cccd,
                             UserRole role, UserStatus status) {

    /** For the list: CCCD shown as ********1234. */
    public static AccountSummary from(User user) {
        return build(user, maskCccd(user.getCccd()));
    }

    /** For the detail of one account: full CCCD. */
    public static AccountSummary fromFull(User user) {
        return build(user, user.getCccd());
    }

    private static AccountSummary build(User user, String cccd) {
        return new AccountSummary(user.getUserId(), user.getFullName(), user.getPhone(), user.getEmail(), cccd,
                user.getRole(), user.getStatus());
    }

    static String maskCccd(String cccd) {
        if (cccd == null || cccd.length() < 4) {
            return cccd;
        }
        return "*".repeat(cccd.length() - 4) + cccd.substring(cccd.length() - 4);
    }
}
