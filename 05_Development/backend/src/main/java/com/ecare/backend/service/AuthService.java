package com.ecare.backend.service;

import com.ecare.backend.dto.auth.LoginRequest;
import com.ecare.backend.dto.auth.LoginResponse;
import com.ecare.backend.dto.auth.UserInfoResponse;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.JwtService;
import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/** UC-01 Login and UC-02 Logout. */
@Service
public class AuthService {

    private static final String TARGET_USER = "User";

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditLogService auditLogService;
    /** Checked when the account does not exist, so a wrong account takes as long as a wrong password. */
    private final String dummyHash;

    public AuthService(UserRepository userRepository, PatientRepository patientRepository,
                       PasswordEncoder passwordEncoder, JwtService jwtService, AuditLogService auditLogService) {
        this.userRepository = userRepository;
        this.patientRepository = patientRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.auditLogService = auditLogService;
        this.dummyHash = passwordEncoder.encode("not-a-real-password");
    }

    /**
     * Order of the checks: account found, password, status, platform. The account status and platform
     * are told only to someone who knows the password.
     */
    public LoginResponse login(LoginRequest request, String ipAddress) {
        Optional<User> found = findAccount(request.identifier());
        if (found.isEmpty()) {
            passwordEncoder.matches(request.password(), dummyHash);
            // No account to link the entry to: kept with the masked identifier so guessing can be seen.
            auditLogService.recordUnknownLogin(request.identifier(), "Unknown account, platform " + request.platform(),
                    ipAddress);
            throw new ApiException(ErrorCode.INVALID_CREDENTIALS);
        }
        User user = found.get();
        String platform = "platform " + request.platform();

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            logFailure(user, "Wrong password, " + platform, ipAddress);
            throw new ApiException(ErrorCode.INVALID_CREDENTIALS);
        }
        if (user.getRole() == UserRole.NURSE || user.getStatus() != UserStatus.Active) {
            // The Nurse role was removed from the system: such an account is always treated as locked.
            logFailure(user, "Account locked, " + platform, ipAddress);
            throw new ApiException(ErrorCode.ACCOUNT_LOCKED);
        }
        if (user.getRole().getPlatform() != request.platform()) {
            logFailure(user, "Role " + user.getRole().getDbValue() + " cannot log in on " + platform, ipAddress);
            throw new ApiException(ErrorCode.WRONG_PLATFORM);
        }

        JwtService.IssuedToken token = jwtService.issue(user);
        auditLogService.record(user.getUserId(), AuditLogService.LOGIN, TARGET_USER,
                user.getUserId().longValue(), "Login, " + platform, ipAddress);
        return new LoginResponse(token.token(), token.expiresAt(), userInfo(user));
    }

    public UserInfoResponse currentUser(AuthenticatedUser principal) {
        User user = userRepository.findById(principal.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
        return userInfo(user);
    }

    private UserInfoResponse userInfo(User user) {
        String gender = null;
        if (user.getRole() == UserRole.ELDERLY) {
            gender = patientRepository.findByUserId(user.getUserId()).map(Patient::getGender).orElse(null);
        }
        return UserInfoResponse.from(user, gender);
    }

    /** The token is not revoked on the server: the app deletes it, and it expires by itself. */
    public void logout(AuthenticatedUser principal, String ipAddress) {
        auditLogService.record(principal.userId(), AuditLogService.LOGOUT, TARGET_USER,
                principal.userId().longValue(), "Logout", ipAddress);
    }

    /** Identifier with "@" is an email, otherwise a phone number. */
    Optional<User> findAccount(String identifier) {
        String value = identifier.trim();
        if (value.contains("@")) {
            return userRepository.findByEmailIgnoreCase(value);
        }
        return userRepository.findByPhone(normalizePhone(value));
    }

    /** "0900 000 001", "0900.000.001" and "0900-000-001" all become "0900000001". */
    static String normalizePhone(String phone) {
        return phone.replaceAll("[\\s.\\-()]", "");
    }

    private void logFailure(User user, String details, String ipAddress) {
        auditLogService.record(user.getUserId(), AuditLogService.LOGIN_FAILED, TARGET_USER,
                user.getUserId().longValue(), details, ipAddress);
    }
}
