package com.ecare.backend.entity;

import java.util.Arrays;

/**
 * Role of an account (column User.role). The role is set when the account is created and never changes (BR-03).
 * Each role works on one platform: Doctor, Staff and Administrator on the web; the others on mobile.
 */
public enum UserRole {
    ELDERLY("Elderly", Platform.MOBILE),
    FAMILY_MEMBER("Family Member", Platform.MOBILE),
    DOCTOR("Doctor", Platform.WEB),
    /** Retired (2026-12-15): kept only to read old accounts and audit entries; no new account, no login. */
    NURSE("Nurse", Platform.MOBILE),
    CAREGIVER("Caregiver", Platform.MOBILE),
    STAFF("Staff", Platform.WEB),
    ADMINISTRATOR("Administrator", Platform.WEB);

    private final String dbValue;
    private final Platform platform;

    UserRole(String dbValue, Platform platform) {
        this.dbValue = dbValue;
        this.platform = platform;
    }

    /** Value stored in the database (allowed by CK_User_role). */
    public String getDbValue() {
        return dbValue;
    }

    public Platform getPlatform() {
        return platform;
    }

    /** Spring Security authority, used with hasRole("DOCTOR") and similar. */
    public String getAuthority() {
        return "ROLE_" + name();
    }

    public static UserRole fromDbValue(String value) {
        return Arrays.stream(values())
                .filter(role -> role.dbValue.equals(value))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown user role: " + value));
    }
}
