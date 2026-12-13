package com.ecare.backend.dto.auth;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;

/** The logged-in user, as the apps need it after login. */
public record UserInfoResponse(
        Integer userId,
        String fullName,
        String email,
        String phone,
        String cccd,
        UserRole role) {

    public static UserInfoResponse from(User user) {
        return new UserInfoResponse(user.getUserId(), user.getFullName(), user.getEmail(),
                user.getPhone(), user.getCccd(), user.getRole());
    }
}
