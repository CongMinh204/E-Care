package com.ecare.backend.controller;

import com.ecare.backend.dto.auth.LoginRequest;
import com.ecare.backend.dto.auth.LoginResponse;
import com.ecare.backend.dto.auth.UserInfoResponse;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-01 Login, UC-02 Logout, and the current user. */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        return authService.login(request, ClientIp.of(http));
    }

    @GetMapping("/me")
    public UserInfoResponse me(@AuthenticationPrincipal AuthenticatedUser user) {
        return authService.currentUser(user);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@AuthenticationPrincipal AuthenticatedUser user, HttpServletRequest http) {
        authService.logout(user, ClientIp.of(http));
        return ResponseEntity.noContent().build();
    }
}
