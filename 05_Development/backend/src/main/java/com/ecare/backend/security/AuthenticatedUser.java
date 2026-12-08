package com.ecare.backend.security;

import com.ecare.backend.entity.UserRole;

/**
 * The logged-in user of the current request. Get it in a controller with
 * {@code @AuthenticationPrincipal AuthenticatedUser user}.
 */
public record AuthenticatedUser(Integer userId, String fullName, UserRole role) {
}
