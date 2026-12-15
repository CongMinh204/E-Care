package com.ecare.backend.config;

import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Account settings. {@code resetPassword} is the password a Staff or Administrator sets when they reset an
 * account (default for testing, change it with ECARE_RESET_PASSWORD before real use). It must follow BR-22.
 */
@Component
public record AccountProperties(@Value("${ecare.account.reset-password:Ecare@2026}") String resetPassword) {
    private static final Pattern BR22 = Pattern.compile("^(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,72}$");

    public AccountProperties {
        if (resetPassword == null || !BR22.matcher(resetPassword).matches()) {
            throw new IllegalArgumentException(
                    "ECARE_RESET_PASSWORD must have at least 8 characters, an uppercase letter, a number and a special character");
        }
    }

    /** Never print the password. */
    @Override
    public String toString() {
        return "AccountProperties[redacted]";
    }
}
