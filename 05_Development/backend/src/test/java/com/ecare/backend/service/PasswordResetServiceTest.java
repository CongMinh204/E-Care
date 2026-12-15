package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.auth.ResetPasswordRequest;
import com.ecare.backend.entity.PasswordResetToken;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PasswordResetTokenRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class PasswordResetServiceTest {

    private static final String IP = "127.0.0.1";
    private static final String NEW_PASSWORD = "NewPass@123";

    private final AuthService authService = mock(AuthService.class);
    private final UserRepository userRepository = mock(UserRepository.class);
    private final PasswordResetTokenRepository tokenRepository = mock(PasswordResetTokenRepository.class);
    private final OtpSender otpSender = mock(OtpSender.class);
    private final AuditLogService auditLogService = mock(AuditLogService.class);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder();
    private PasswordResetService service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new PasswordResetService(authService, userRepository, tokenRepository, encoder, otpSender,
                auditLogService);
        user = account(UserRole.DOCTOR, UserStatus.Active);
        when(authService.findAccount("doctor@ecare.test")).thenReturn(Optional.of(user));
    }

    private User account(UserRole role, UserStatus status) {
        User u = new User();
        u.setUserId(3);
        u.setFullName("Sample");
        u.setPhone("0900000003");
        u.setEmail("doctor@ecare.test");
        u.setPasswordHash(encoder.encode("Old@Pass1"));
        u.setRole(role);
        u.setStatus(status);
        return u;
    }

    /** Sent {@code minutesAgo} minutes ago: it expires OTP_LIFETIME after it was sent. */
    private PasswordResetToken codeSentMinutesAgo(String otp, long minutesAgo) {
        PasswordResetToken token = new PasswordResetToken();
        token.setUser(user);
        token.setTokenCode(encoder.encode(otp));
        token.setExpiresAt(LocalDateTime.now().minusMinutes(minutesAgo).plus(PasswordResetService.OTP_LIFETIME));
        return token;
    }

    private ResetPasswordRequest reset(String otp) {
        return new ResetPasswordRequest("doctor@ecare.test", otp, NEW_PASSWORD);
    }

    private ErrorCode errorOf(Runnable call) {
        try {
            call.run();
        } catch (ApiException ex) {
            return ex.getErrorCode();
        }
        throw new AssertionError("Expected an ApiException");
    }

    // ---- step 1: ask for a code

    @Test
    void sendsCodeAndStoresOnlyItsHash() {
        service.requestReset("doctor@ecare.test", IP);

        ArgumentCaptor<PasswordResetToken> saved = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(tokenRepository).save(saved.capture());
        ArgumentCaptor<String> otp = ArgumentCaptor.forClass(String.class);
        verify(otpSender).send(eq(user), otp.capture(), eq(10));

        assertThat(otp.getValue()).matches("\\d{6}");
        assertThat(saved.getValue().getTokenCode()).isNotEqualTo(otp.getValue());
        assertThat(encoder.matches(otp.getValue(), saved.getValue().getTokenCode())).isTrue();
        assertThat(saved.getValue().getExpiresAt()).isAfter(LocalDateTime.now().plusMinutes(9));
        assertThat(saved.getValue().getFailedAttempts()).isZero();
    }

    @Test
    void unknownAccountGetsNothingAndNoError() {
        when(authService.findAccount("nobody@ecare.test")).thenReturn(Optional.empty());

        service.requestReset("nobody@ecare.test", IP);

        verify(tokenRepository, never()).save(any());
        verify(otpSender, never()).send(any(), anyString(), anyInt());
    }

    @Test
    void lockedAccountGetsNothing() {
        user.setStatus(UserStatus.Locked);

        service.requestReset("doctor@ecare.test", IP);

        verify(otpSender, never()).send(any(), anyString(), anyInt());
    }

    @Test
    void askingAgainTooFastSendsNothing() {
        when(tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user))
                .thenReturn(Optional.of(codeSentMinutesAgo("123456", 0)));

        service.requestReset("doctor@ecare.test", IP);

        verify(otpSender, never()).send(any(), anyString(), anyInt());
    }

    @Test
    void newCodeReplacesTheOldOneAfterTheWait() {
        PasswordResetToken old = codeSentMinutesAgo("123456", 2);
        when(tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user)).thenReturn(Optional.of(old));

        service.requestReset("doctor@ecare.test", IP);

        assertThat(old.getUsedAt()).isNotNull();
        verify(otpSender).send(eq(user), anyString(), eq(10));
    }

    @Test
    void failureToSendDoesNotChangeTheAnswer() {
        doThrow(new RuntimeException("mail server down")).when(otpSender).send(any(), anyString(), anyInt());

        service.requestReset("doctor@ecare.test", IP); // must not throw

        verify(tokenRepository).save(any());
    }

    // ---- step 2: code + new password

    @Test
    void rightCodeChangesThePasswordAndUsesUpTheCode() {
        PasswordResetToken token = codeSentMinutesAgo("123456", 1);
        when(tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user)).thenReturn(Optional.of(token));

        service.resetPassword(reset(" 123456 "), IP);

        assertThat(encoder.matches(NEW_PASSWORD, user.getPasswordHash())).isTrue();
        assertThat(token.getUsedAt()).isNotNull();
        verify(auditLogService).record(eq(3), eq(AuditLogService.PASSWORD_RESET), anyString(), eq(3L), any(), eq(IP));
    }

    @Test
    void wrongCodeIsRefusedAndCounted() {
        PasswordResetToken token = codeSentMinutesAgo("123456", 1);
        when(tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user)).thenReturn(Optional.of(token));

        ErrorCode code = errorOf(() -> service.resetPassword(reset("000000"), IP));

        assertThat(code).isEqualTo(ErrorCode.INVALID_OTP);
        assertThat(token.getFailedAttempts()).isEqualTo(1);
        assertThat(token.getUsedAt()).isNull();
        verify(userRepository, never()).save(any());
    }

    @Test
    void codeIsCancelledAfterTooManyWrongTries() {
        PasswordResetToken token = codeSentMinutesAgo("123456", 1);
        token.setFailedAttempts(PasswordResetService.MAX_WRONG_TRIES);
        when(tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user)).thenReturn(Optional.of(token));

        ErrorCode code = errorOf(() -> service.resetPassword(reset("123456"), IP)); // even the right code

        assertThat(code).isEqualTo(ErrorCode.INVALID_OTP);
        verify(userRepository, never()).save(any());
    }

    @Test
    void expiredCodeIsRefused() {
        PasswordResetToken token = codeSentMinutesAgo("123456", 11);
        when(tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user)).thenReturn(Optional.of(token));

        assertThat(errorOf(() -> service.resetPassword(reset("123456"), IP))).isEqualTo(ErrorCode.INVALID_OTP);
    }

    @Test
    void noCodeAskedForIsRefused() {
        when(tokenRepository.findFirstByUserAndUsedAtIsNullOrderByIdDesc(user)).thenReturn(Optional.empty());

        assertThat(errorOf(() -> service.resetPassword(reset("123456"), IP))).isEqualTo(ErrorCode.INVALID_OTP);
    }

    @Test
    void unknownAccountGivesTheSameError() {
        when(authService.findAccount("nobody@ecare.test")).thenReturn(Optional.empty());

        ErrorCode code = errorOf(() -> service.resetPassword(
                new ResetPasswordRequest("nobody@ecare.test", "123456", NEW_PASSWORD), IP));

        assertThat(code).isEqualTo(ErrorCode.INVALID_OTP);
    }
}
