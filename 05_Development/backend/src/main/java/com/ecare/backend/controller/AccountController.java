package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.account.AccountDetail;
import com.ecare.backend.dto.account.AccountRequest;
import com.ecare.backend.dto.account.AccountSummary;
import com.ecare.backend.dto.account.CreatedAccountResponse;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.AccountService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * UC-06 Manage Staff Accounts (Administrator, under /api/v1/admin/accounts) and UC-64 Manage Employee Accounts
 * (Staff, under /api/v1/staff/accounts). The same screen calls one of the two paths; the role in the URL is
 * checked by the security rules and the service decides which accounts that role may manage.
 */
@RestController
@RequestMapping({"/api/v1/admin/accounts", "/api/v1/staff/accounts"})
@RequiredArgsConstructor
public class AccountController {

    private final AccountService accountService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<AccountSummary>>> list(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) UserRole role,
            @RequestParam(required = false) UserStatus status,
            @RequestParam(required = false) String q) {
        return ok(accountService.list(user.role(), role, status, q), "Request successful");
    }

    @GetMapping("/{userId}")
    public ResponseEntity<ApiResponse<AccountDetail>> get(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable Integer userId) {
        return ok(accountService.get(user.role(), userId), "Request successful");
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CreatedAccountResponse>> create(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody AccountRequest request, HttpServletRequest http) {
        var created = accountService.create(user, request, ClientIp.of(http));
        return ResponseEntity.status(HttpStatus.CREATED).body(
                ApiResponse.<CreatedAccountResponse>builder()
                        .success(true).message("Account created").payload(created).build());
    }

    @PutMapping("/{userId}")
    public ResponseEntity<ApiResponse<AccountDetail>> update(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable Integer userId,
            @Valid @RequestBody AccountRequest request, HttpServletRequest http) {
        return ok(accountService.update(user, userId, request, ClientIp.of(http)), "Account saved");
    }

    @PostMapping("/{userId}/lock")
    public ResponseEntity<ApiResponse<AccountDetail>> lock(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable Integer userId, HttpServletRequest http) {
        return ok(accountService.setStatus(user, userId, UserStatus.Locked, ClientIp.of(http)), "Account locked");
    }

    @PostMapping("/{userId}/unlock")
    public ResponseEntity<ApiResponse<AccountDetail>> unlock(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable Integer userId, HttpServletRequest http) {
        return ok(accountService.setStatus(user, userId, UserStatus.Active, ClientIp.of(http)), "Account unlocked");
    }

    @PostMapping("/{userId}/reset-password")
    public ResponseEntity<ApiResponse<AccountDetail>> resetPassword(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable Integer userId, HttpServletRequest http) {
        return ok(accountService.resetPassword(user, userId, ClientIp.of(http)), "Password reset");
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T payload, String message) {
        return ResponseEntity.ok(ApiResponse.<T>builder().success(true).message(message).payload(payload).build());
    }
}
