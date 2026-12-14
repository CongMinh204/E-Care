package com.ecare.backend.dto.auth;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.fasterxml.jackson.annotation.JsonInclude;

/** The logged-in user, as the apps need it after login. */
public record UserInfoResponse(
        Integer userId,
        String fullName,
        String email,
        String phone,
        String cccd,
        UserRole role,
        @JsonInclude(JsonInclude.Include.NON_NULL) String gender) {

    public static UserInfoResponse from(User user, String gender) {
        return new UserInfoResponse(user.getUserId(), user.getFullName(), user.getEmail(),
                user.getPhone(), user.getCccd(), user.getRole(), gender);
    }
}
