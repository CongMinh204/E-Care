package com.ecare.backend.security;

import jakarta.servlet.http.HttpServletRequest;

/** IP address of the caller, for the audit log. */
public final class ClientIp {

    private static final int MAX_LENGTH = 45; // AuditLog.ip_address nvarchar(45)

    private ClientIp() {
    }

    public static String of(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        String ip = (forwarded != null && !forwarded.isBlank())
                ? forwarded.split(",")[0].trim()
                : request.getRemoteAddr();
        if (ip == null) {
            return null;
        }
        return ip.length() > MAX_LENGTH ? ip.substring(0, MAX_LENGTH) : ip;
    }
}
