package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.auth.RegisterRequest;
import com.ecare.backend.dto.auth.RegisterRequest.Gender;
import com.ecare.backend.dto.auth.UserInfoResponse;
import com.ecare.backend.entity.FamilyMember;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.FamilyMemberRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDate;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

class RegistrationServiceTest {

    private static final String IP = "127.0.0.1";

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private UserRepository userRepository;
    private PatientRepository patientRepository;
    private FamilyMemberRepository familyMemberRepository;
    private AuditLogService auditLogService;
    private RegistrationService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        patientRepository = mock(PatientRepository.class);
        familyMemberRepository = mock(FamilyMemberRepository.class);
        auditLogService = mock(AuditLogService.class);
        service = new RegistrationService(userRepository, patientRepository, familyMemberRepository, encoder,
                auditLogService, new TransactionTemplate(mock(PlatformTransactionManager.class)));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setUserId(12);
            return u;
        });
    }

    private RegisterRequest elderly(String phone, String email, String cccd) {
        return new RegisterRequest(UserRole.ELDERLY, "  Nguyễn   Thị Lan ", phone, email, cccd, "Abcdef1!", true,
                LocalDate.of(1950, 3, 15), Gender.FEMALE, null);
    }

    private RegisterRequest family(String phone, String email, String address) {
        return new RegisterRequest(UserRole.FAMILY_MEMBER, "Trần Văn B", phone, email, "079123456780", "Abcdef1!",
                true, null, null, address);
    }

    private ErrorCode errorOf(Runnable call) {
        try {
            call.run();
        } catch (ApiException ex) {
            return ex.getErrorCode();
        }
        return null;
    }

    @Test
    void registersElderlyWithInactivePatient() {
        UserInfoResponse result = service.register(elderly("0912 345 678", null, "079123456789"), IP);

        ArgumentCaptor<User> user = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(user.capture());
        assertThat(user.getValue().getPhone()).isEqualTo("0912345678");
        assertThat(user.getValue().getFullName()).isEqualTo("Nguyễn Thị Lan");
        assertThat(user.getValue().getEmail()).isNull();
        assertThat(user.getValue().getRole()).isEqualTo(UserRole.ELDERLY);
        assertThat(user.getValue().getStatus()).isEqualTo(UserStatus.Active);
        assertThat(user.getValue().getCreatedBy()).isNull();
        assertThat(encoder.matches("Abcdef1!", user.getValue().getPasswordHash())).isTrue();

        ArgumentCaptor<Patient> patient = ArgumentCaptor.forClass(Patient.class);
        verify(patientRepository).save(patient.capture());
        assertThat(patient.getValue().getUserId()).isEqualTo(12);
        assertThat(patient.getValue().getPatientCode()).isEqualTo("BN000012");
        assertThat(patient.getValue().getGender()).isEqualTo("Female");
        assertThat(patient.getValue().getStatus()).isEqualTo("Inactive");
        verify(auditLogService).record(eq(12), eq(AuditLogService.ACCOUNT_REGISTER), anyString(), eq(12L),
                anyString(), eq(IP));
        assertThat(result.role()).isEqualTo(UserRole.ELDERLY);
    }

    @Test
    void registersFamilyMemberWithAddress() {
        service.register(family("0912345678", "b@ecare.test", " 1 Le Loi, Q1 "), IP);

        ArgumentCaptor<FamilyMember> member = ArgumentCaptor.forClass(FamilyMember.class);
        verify(familyMemberRepository).save(member.capture());
        assertThat(member.getValue().getAddress()).isEqualTo("1 Le Loi, Q1");
        verify(patientRepository, never()).save(any());
    }

    @Test
    void familyMemberNeedsEmailAndAddress() {
        assertThat(errorOf(() -> service.register(family("0912345678", null, "1 Le Loi"), IP)))
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
        assertThat(errorOf(() -> service.register(family("0912345678", "b@ecare.test", " "), IP)))
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
        verify(userRepository, never()).save(any());
    }

    @Test
    void elderlyNeedsBirthDateInThePastAndGender() {
        RegisterRequest future = new RegisterRequest(UserRole.ELDERLY, "A", "0912345678", null, "079123456789",
                "Abcdef1!", true, LocalDate.now().plusDays(1), Gender.MALE, null);
        RegisterRequest noGender = new RegisterRequest(UserRole.ELDERLY, "A", "0912345678", null, "079123456789",
                "Abcdef1!", true, LocalDate.of(1950, 1, 1), null, null);
        assertThat(errorOf(() -> service.register(future, IP))).isEqualTo(ErrorCode.VALIDATION_ERROR);
        assertThat(errorOf(() -> service.register(noGender, IP))).isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @Test
    void refusesOtherRolesAndBadPhone() {
        RegisterRequest doctor = new RegisterRequest(UserRole.DOCTOR, "A", "0912345678", "a@ecare.test",
                "079123456789", "Abcdef1!", true, null, null, "x");
        assertThat(errorOf(() -> service.register(doctor, IP))).isEqualTo(ErrorCode.VALIDATION_ERROR);
        assertThat(errorOf(() -> service.register(elderly("12345", null, "079123456789"), IP)))
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @Test
    void refusesUsedPhoneEmailAndCccd() {
        User other = new User();
        other.setUserId(9);
        when(userRepository.findByPhone("0912345678")).thenReturn(Optional.of(other));
        assertThat(errorOf(() -> service.register(elderly("0912345678", null, "079123456789"), IP)))
                .isEqualTo(ErrorCode.PHONE_ALREADY_USED);

        when(userRepository.findByEmailIgnoreCase("used@ecare.test")).thenReturn(Optional.of(other));
        assertThat(errorOf(() -> service.register(elderly("0900000099", "used@ecare.test", "079123456789"), IP)))
                .isEqualTo(ErrorCode.EMAIL_ALREADY_USED);

        when(userRepository.findByCccd("079123456700")).thenReturn(Optional.of(other));
        assertThat(errorOf(() -> service.register(elderly("0900000099", null, "079123456700"), IP)))
                .isEqualTo(ErrorCode.CCCD_ALREADY_USED);
        verify(userRepository, never()).save(any());
    }
}
