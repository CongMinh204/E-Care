package com.ecare.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.security.AuthenticatedUser;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

class CurrentActorTest {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void buildsActorFromLoggedInUser() {
        login(new AuthenticatedUser(7, "Test Family", UserRole.FAMILY_MEMBER));
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.0.0.5");

        CurrentActor actor = CurrentActor.fromRequest(request);

        assertEquals(7, actor.userId());
        assertTrue(actor.isFamilyMember());
        assertEquals("10.0.0.5", actor.ipAddress());
    }

    @Test
    void cutsVeryLongForwardedAddressToAuditLogSize() {
        login(new AuthenticatedUser(7, "Test Doctor", UserRole.DOCTOR));
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Forwarded-For", "1".repeat(100));

        CurrentActor actor = CurrentActor.fromRequest(request);

        assertEquals(45, actor.ipAddress().length());
    }

    @Test
    void refusesWhenNobodyIsLoggedIn() {
        ApiException error = assertThrows(ApiException.class,
                () -> CurrentActor.fromRequest(new MockHttpServletRequest()));

        assertEquals(ErrorCode.UNAUTHENTICATED, error.getErrorCode());
    }

    private static void login(AuthenticatedUser user) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user, null, List.of()));
    }
}
