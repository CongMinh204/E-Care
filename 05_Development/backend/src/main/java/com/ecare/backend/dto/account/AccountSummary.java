package com.ecare.backend.dto.account;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;

/** One row of the account list. */
public record AccountSummary(Integer userId, String fullName, String phone, String email, UserRole role,
                             UserStatus status) {

    public static AccountSummary from(User user) {
        return new AccountSummary(user.getUserId(), user.getFullName(), user.getPhone(), user.getEmail(),
                user.getRole(), user.getStatus());
    }
}
