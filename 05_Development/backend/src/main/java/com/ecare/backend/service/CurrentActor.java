package com.ecare.backend.service;

import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Method;

/**
 * Authenticated actor for the current request.
 * Compatible with M1's AuthenticatedUser(userId, fullName, role) record once merged.
 */
public record CurrentActor(Integer userId, String role, String ipAddress) {
    
    public boolean isDoctor() {
        return "Doctor".equalsIgnoreCase(role);
    }

    public boolean isStaff() {
        return "Staff".equalsIgnoreCase(role);
    }

    public boolean isElderly() {
        return "Elderly".equalsIgnoreCase(role);
    }

    public boolean isFamilyMember() {
        return "Family Member".equalsIgnoreCase(role);
    }

    public boolean isCaregiver() {
        return "Caregiver".equalsIgnoreCase(role);
    }

    public boolean isNurse() {
        return "Nurse".equalsIgnoreCase(role);
    }

    public static CurrentActor fromRequest(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getPrincipal() == null) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED);
        }

        String ipAddress = extractClientIp(request);
        Object principal = auth.getPrincipal();

        if (principal instanceof CurrentActor actor) {
            return new CurrentActor(actor.userId(), actor.role(), ipAddress);
        }

        try {
            Method userIdMethod = principal.getClass().getMethod("userId");
            Method roleMethod = principal.getClass().getMethod("role");
            Integer userId = (Integer) userIdMethod.invoke(principal);
            String role = resolveRoleName(roleMethod.invoke(principal));
            if (userId != null && role != null) {
                return new CurrentActor(userId, role, ipAddress);
            }
        } catch (ReflectiveOperationException ignored) {
            // Fall through to UNAUTHENTICATED.
        }

        throw new ApiException(ErrorCode.UNAUTHENTICATED);
    }

    private static String resolveRoleName(Object rawRole) {
        if (rawRole == null) {
            return null;
        }
        if (rawRole instanceof String s) {
            return s;
        }
        try {
            Object val = rawRole.getClass().getMethod("getDbValue").invoke(rawRole);
            if (val instanceof String s) {
                return s;
            }
        } catch (ReflectiveOperationException ignored) {
            // Fall back to toString().
        }
        return rawRole.toString();
    }

    private static String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
