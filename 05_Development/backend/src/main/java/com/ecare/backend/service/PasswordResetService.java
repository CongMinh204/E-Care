package com.ecare.backend.service;

import com.ecare.backend.dto.auth.ResetPasswordRequest;
import com.ecare.backend.entity.PasswordResetToken;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PasswordResetTokenRepository;
import com.ecare.backend.repository.UserRepository;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC-03 Reset Password: the user asks for a 6-digit code, then sends the code with a new password. */
@Service
@RequiredArgsConstructor
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

    // Default values, kept in code (see CLAUDE.md: time values are not tables).
    static final Duration OTP_LIFETIME = Duration.ofMinutes(10);
    static final Duration RESEND_WAIT = Duration.ofSeconds(60);
    static final int MAX_WRONG_TRIES = 5;

    private static final String TARGET_USER = "User";

    private final AuthService authService;
    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final OtpSender otpSender;
    private final AuditLogService auditLogService;
    private final SecureRandom random = new SecureRandom();

    /**
     * Step 1. Does nothing visible when the account does not exist, is locked, or a code was sent
     * a moment ago, so the answer never tells whether an account exists.
     */
    @Transactional
    public void requestReset(String identifier, String ipAddress) {
        Optional<User> found = authService.findAccount(identifier).filter(PasswordResetService::isActive);
        if (found.isEmpty()) {
            return;
        }
        User user = found.get();
        LocalDateTime now = LocalDateTime.now();

        Optional<PasswordResetToken> unused = tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user);
        if (unused.isPresent()) {
            PasswordResetToken old = unused.get();
            LocalDateTime sentAt = old.getExpiresAt().minus(OTP_LIFETIME);
            if (now.isBefore(sentAt.plus(RESEND_WAIT))) {
                return; // asked again too fast
            }
            old.setUsedAt(now); // the new code replaces the old one
        }

        String otp = String.format("%06d", random.nextInt(1_000_000));
        PasswordResetToken token = new PasswordResetToken();
        token.setUser(user);
        token.setTokenCode(passwordEncoder.encode(otp)); // only the hash is stored
        token.setExpiresAt(now.plus(OTP_LIFETIME));
        tokenRepository.save(token);
        audit(user, AuditLogService.PASSWORD_RESET_REQUEST, ipAddress);

        try {
            otpSender.send(user, otp, (int) OTP_LIFETIME.toMinutes());
        } catch (RuntimeException ex) {
            // The answer must stay the same, so the failure is only logged.
            log.error("Could not send the reset code to user {}", user.getUserId(), ex);
        }
    }

    /**
     * Step 2. Every problem with the code gives the same INVALID_OTP error.
     * noRollbackFor: the wrong-try counter must be kept even though an error is thrown.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public void resetPassword(ResetPasswordRequest request, String ipAddress) {
        User user = authService.findAccount(request.identifier())
                .filter(PasswordResetService::isActive)
                .orElseThrow(() -> new ApiException(ErrorCode.INVALID_OTP));
        PasswordResetToken token = tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user)
                .orElseThrow(() -> new ApiException(ErrorCode.INVALID_OTP));
        LocalDateTime now = LocalDateTime.now();

        if (token.getExpiresAt().isBefore(now) || token.getFailedAttempts() >= MAX_WRONG_TRIES) {
            throw new ApiException(ErrorCode.INVALID_OTP);
        }
        if (!passwordEncoder.matches(request.otp().trim(), token.getTokenCode())) {
            token.setFailedAttempts(token.getFailedAttempts() + 1);
            tokenRepository.save(token);
            audit(user, AuditLogService.PASSWORD_RESET_FAILED, ipAddress);
            throw new ApiException(ErrorCode.INVALID_OTP);
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        token.setUsedAt(now);
        tokenRepository.save(token);
        audit(user, AuditLogService.PASSWORD_RESET, ipAddress);
    }

    private static boolean isActive(User user) {
        return user.getStatus() == UserStatus.Active;
    }

    private void audit(User user, String action, String ipAddress) {
        auditLogService.record(user.getUserId(), action, TARGET_USER, user.getUserId().longValue(), null, ipAddress);
    }
}
