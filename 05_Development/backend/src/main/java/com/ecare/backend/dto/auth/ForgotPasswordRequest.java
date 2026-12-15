package com.ecare.backend.dto.auth;

import jakarta.validation.constraints.NotBlank;

/**
 * UC-03 Reset Password, step 1: ask for a code.
 *
 * @param identifier phone number or email of the account
 */
public record ForgotPasswordRequest(@NotBlank String identifier) {
}
