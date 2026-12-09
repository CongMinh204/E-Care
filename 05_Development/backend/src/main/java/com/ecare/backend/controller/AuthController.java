package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.auth.ForgotPasswordRequest;
import com.ecare.backend.dto.auth.LoginRequest;
import com.ecare.backend.dto.auth.LoginResponse;
import com.ecare.backend.dto.auth.ResetPasswordRequest;
import com.ecare.backend.dto.auth.UserInfoResponse;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.AuthService;
import com.ecare.backend.service.PasswordResetService;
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

/** UC-01 Login, UC-02 Logout, UC-03 Reset Password, and the current user. */
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final PasswordResetService passwordResetService;

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<LoginResponse>> login(
            @Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        var auth = authService.login(request, ClientIp.of(http));

        return ResponseEntity.ok(
                ApiResponse.<LoginResponse>builder()
                        .success(true)
                        .message("Login successful")
                        .payload(auth)
                        .build()
        );
    }

    /** UC-03 step 1. The answer is always the same, so it does not tell whether the account exists. */
    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse<Void>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request, HttpServletRequest http) {
        passwordResetService.requestReset(request.identifier(), ClientIp.of(http));

        return ResponseEntity.ok(
                ApiResponse.<Void>builder()
                        .success(true)
                        .message("If the account exists, a code has been sent")
                        .build()
        );
    }

    /** UC-03 step 2. */
    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse<Void>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request, HttpServletRequest http) {
        passwordResetService.resetPassword(request, ClientIp.of(http));

        return ResponseEntity.ok(
                ApiResponse.<Void>builder()
                        .success(true)
                        .message("Password changed")
                        .build()
        );
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserInfoResponse>> me(@AuthenticationPrincipal AuthenticatedUser user) {
        var userInfo = authService.currentUser(user);

        return ResponseEntity.ok(
                ApiResponse.<UserInfoResponse>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(userInfo)
                        .build()
        );
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@AuthenticationPrincipal AuthenticatedUser user, HttpServletRequest http) {
        authService.logout(user, ClientIp.of(http));
        return ResponseEntity.noContent().build();
    }
}
