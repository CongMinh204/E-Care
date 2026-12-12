package com.ecare.backend.service;

import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Authenticated actor for the current request: who is calling, with which role, from which IP.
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

    /** Builds the actor from the logged-in user that the JWT filter put in the security context. */
    public static CurrentActor fromRequest(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthenticatedUser user)) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED);
        }
        // ClientIp cuts the address to 45 characters, the size of AuditLog.ip_address.
        return new CurrentActor(user.userId(), user.role().getDbValue(), ClientIp.of(request));
    }
}
