package com.ecare.backend.dto.auth;

import com.ecare.backend.entity.UserRole;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * UC-08 Register Account (mobile). Elderly and Family Member register themselves.
 * Common fields are always needed; the rest depend on the account type, and the service checks them:
 * Elderly needs dateOfBirth and gender; Family Member needs email and address.
 *
 * @param accountType ELDERLY or FAMILY_MEMBER
 * @param cccd        exactly 12 digits (required for both types)
 * @param password    must follow BR-22
 */
public record RegisterRequest(
        @NotNull UserRole accountType,
        @NotBlank @Size(max = 150) String fullName,
        @NotBlank @Size(max = 20) String phone,
        @Email @Size(max = 255) String email,
        @NotBlank @Pattern(regexp = "\\d{12}", message = "CCCD must have exactly 12 digits") String cccd,
        @NotBlank
        @Size(max = 72) // BCrypt only uses the first 72 bytes
        @Pattern(regexp = "^(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}$",
                message = "Password must have at least 8 characters, an uppercase letter, a number and a special character")
        String password,
        @AssertTrue(message = "The terms of use must be accepted") boolean acceptTerms,
        LocalDate dateOfBirth,
        Gender gender,
        @Size(max = 255) String address) {

    /** Gender of an elderly user; dbValue is what the Patient table stores. */
    public enum Gender {
        MALE("Male"), FEMALE("Female"), OTHER("Other");

        private final String dbValue;

        Gender(String dbValue) {
            this.dbValue = dbValue;
        }

        /** The gender stored in the Patient table, or null when the text is not one of the three values. */
        public static Gender fromDbValue(String value) {
            for (Gender g : values()) {
                if (g.dbValue.equalsIgnoreCase(value)) {
                    return g;
                }
            }
            return null;
        }

        public String getDbValue() {
            return dbValue;
        }
    }
}
