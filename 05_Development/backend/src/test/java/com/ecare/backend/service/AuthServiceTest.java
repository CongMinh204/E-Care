package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.auth.LoginRequest;
import com.ecare.backend.dto.auth.LoginResponse;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.entity.Platform;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.JwtService;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthServiceTest {

    private static final String PASSWORD = "Ecare@2026";
    private static final String IP = "127.0.0.1";

    // Low cost factor to keep the tests fast
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private final JwtService jwtService = new JwtService("test-secret-with-at-least-32-characters!", 60);
    private final PatientRepository patients = mock(PatientRepository.class);
    private UserRepository userRepository;
    private AuditLogService auditLogService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        auditLogService = mock(AuditLogService.class);
        authService = new AuthService(userRepository, patients, encoder, jwtService, auditLogService);
    }

    private User account(int id, UserRole role, UserStatus status) {
        User user = new User();
        user.setUserId(id);
        user.setFullName("Sample");
        user.setPhone("0900000003");
        user.setEmail("doctor@ecare.test");
        user.setPasswordHash(encoder.encode(PASSWORD));
        user.setRole(role);
        user.setStatus(status);
        return user;
    }

    private ErrorCode errorOf(Runnable call) {
        try {
            call.run();
        } catch (ApiException ex) {
            return ex.getErrorCode();
        }
        throw new AssertionError("Expected an ApiException");
    }

    @Test
    void elderlyGenderComesFromTheSignedInPatientsProfile() {
        User elderly = account(6, UserRole.ELDERLY, UserStatus.Active);
        Patient patient = new Patient();
        patient.setGender("Male");
        when(userRepository.findByPhone("0900000006")).thenReturn(Optional.of(elderly));
        when(userRepository.findById(6)).thenReturn(Optional.of(elderly));
        when(patients.findByUserId(6)).thenReturn(Optional.of(patient));
        var principal = new AuthenticatedUser(6, "Sample", UserRole.ELDERLY);

        var login = authService.login(new LoginRequest("0900000006", PASSWORD, Platform.MOBILE), IP);
        assertThat(login.user().gender()).isEqualTo("Male");
        patient.setGender("Female");
        assertThat(authService.currentUser(principal).gender()).isEqualTo("Female");
        when(patients.findByUserId(6)).thenReturn(Optional.empty());
        assertThat(authService.currentUser(principal).gender()).isNull();
    }

    @Test
    void doctorLogsInOnWebWithPhone() {
        User doctor = account(3, UserRole.DOCTOR, UserStatus.Active);
        when(userRepository.findByPhone("0900000003")).thenReturn(Optional.of(doctor));

        LoginResponse response = authService.login(new LoginRequest("0900 000 003", PASSWORD, Platform.WEB), IP);

        assertThat(response.user().role()).isEqualTo(UserRole.DOCTOR);
        assertThat(response.user().gender()).isNull();
        verify(patients, never()).findByUserId(any());
        assertThat(jwtService.parseUserId(response.token())).contains(3);
        verify(auditLogService).record(eq(3), eq(AuditLogService.LOGIN), eq("User"), eq(3L), anyString(), eq(IP));
    }

    @Test
    void staffLogsInWithEmailIgnoringCase() {
        User staff = account(2, UserRole.STAFF, UserStatus.Active);
        when(userRepository.findByEmailIgnoreCase("Staff@Ecare.test")).thenReturn(Optional.of(staff));

        LoginResponse response = authService.login(new LoginRequest(" Staff@Ecare.test ", PASSWORD, Platform.WEB), IP);

        assertThat(response.user().userId()).isEqualTo(2);
    }

    @Test
    void wrongPasswordIsRefusedAndLogged() {
        User admin = account(1, UserRole.ADMINISTRATOR, UserStatus.Active);
        when(userRepository.findByPhone("0900000001")).thenReturn(Optional.of(admin));

        ErrorCode code = errorOf(() -> authService.login(new LoginRequest("0900000001", "Wrong@123", Platform.WEB), IP));

        assertThat(code).isEqualTo(ErrorCode.INVALID_CREDENTIALS);
        verify(auditLogService).record(eq(1), eq(AuditLogService.LOGIN_FAILED), eq("User"), eq(1L), anyString(), eq(IP));
    }

    @Test
    void unknownAccountIsRefusedAndKeptInTheLogWithoutAnAccount() {
        when(userRepository.findByPhone(anyString())).thenReturn(Optional.empty());

        ErrorCode code = errorOf(() -> authService.login(new LoginRequest("0999999999", PASSWORD, Platform.WEB), IP));

        assertThat(code).isEqualTo(ErrorCode.INVALID_CREDENTIALS);
        verify(auditLogService, never()).record(any(), any(), any(), any(), any(), any());
        verify(auditLogService).recordUnknownLogin(eq("0999999999"), anyString(), eq(IP));
    }

    @Test
    void lockedAccountIsRefused() {
        User locked = account(3, UserRole.DOCTOR, UserStatus.Locked);
        when(userRepository.findByPhone("0900000003")).thenReturn(Optional.of(locked));

        ErrorCode code = errorOf(() -> authService.login(new LoginRequest("0900000003", PASSWORD, Platform.WEB), IP));

        assertThat(code).isEqualTo(ErrorCode.ACCOUNT_LOCKED);
    }

    @Test
    void lockedAccountWithWrongPasswordOnlySeesWrongCredentials() {
        User locked = account(3, UserRole.DOCTOR, UserStatus.Locked);
        when(userRepository.findByPhone("0900000003")).thenReturn(Optional.of(locked));

        ErrorCode code = errorOf(() -> authService.login(new LoginRequest("0900000003", "Wrong@123", Platform.WEB), IP));

        assertThat(code).isEqualTo(ErrorCode.INVALID_CREDENTIALS);
    }

    @Test
    void elderlyCannotLogInOnWeb() {
        User elderly = account(6, UserRole.ELDERLY, UserStatus.Active);
        when(userRepository.findByPhone("0900000006")).thenReturn(Optional.of(elderly));

        ErrorCode code = errorOf(() -> authService.login(new LoginRequest("0900000006", PASSWORD, Platform.WEB), IP));

        assertThat(code).isEqualTo(ErrorCode.WRONG_PLATFORM);
    }

    @Test
    void doctorCannotLogInOnMobile() {
        User doctor = account(3, UserRole.DOCTOR, UserStatus.Active);
        when(userRepository.findByPhone("0900000003")).thenReturn(Optional.of(doctor));

        ErrorCode code = errorOf(() -> authService.login(new LoginRequest("0900000003", PASSWORD, Platform.MOBILE), IP));

        assertThat(code).isEqualTo(ErrorCode.WRONG_PLATFORM);
    }

    @Test
    void phoneIsNormalized() {
        assertThat(AuthService.normalizePhone("0900.000-001 ")).isEqualTo("0900000001");
        assertThat(AuthService.normalizePhone("(0900) 000 001")).isEqualTo("0900000001");
    }
}
