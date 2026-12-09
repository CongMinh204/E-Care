package com.ecare.backend.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * UC-03 Reset Password, step 2: the code and the new password.
 *
 * @param identifier  phone number or email of the account
 * @param otp         the 6-digit code that was sent
 * @param newPassword must follow BR-22: at least 8 characters, an uppercase letter, a number, a special character
 */
public record ResetPasswordRequest(
        @NotBlank String identifier,
        @NotBlank String otp,
        @NotBlank
        @Size(max = 72) // BCrypt only uses the first 72 bytes
        @Pattern(regexp = "^(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}$",
                message = "Password must have at least 8 characters, an uppercase letter, a number and a special character")
        String newPassword) {
}
