package com.ecare.backend.dto.auth;

import com.ecare.backend.entity.Platform;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * UC-01 Login.
 *
 * @param identifier phone number or email
 * @param password   plain password, checked against the BCrypt hash
 * @param platform   WEB or MOBILE; an account can only log in on the platform of its role
 */
public record LoginRequest(
        @NotBlank String identifier,
        @NotBlank String password,
        @NotNull Platform platform) {
}
