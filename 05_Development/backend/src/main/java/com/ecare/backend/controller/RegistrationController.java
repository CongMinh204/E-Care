package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.auth.RegisterRequest;
import com.ecare.backend.dto.auth.UserInfoResponse;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.RegistrationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** UC-08 Register Account (public, used by the mobile app). The user logs in afterwards. */
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class RegistrationController {

    private final RegistrationService registrationService;

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<UserInfoResponse>> register(
            @Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        UserInfoResponse user = registrationService.register(request, ClientIp.of(http));

        return ResponseEntity.status(HttpStatus.CREATED).body(
                ApiResponse.<UserInfoResponse>builder()
                        .success(true)
                        .message("Account registered")
                        .payload(user)
                        .build()
        );
    }
}
