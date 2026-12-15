package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.config.AccountProperties;
import com.ecare.backend.dto.account.AccountDetail;
import com.ecare.backend.dto.account.AccountRequest;
import com.ecare.backend.dto.account.AccountSummary;
import com.ecare.backend.dto.account.CreatedAccountResponse;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Staff;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.StaffRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class AccountServiceTest {

    private static final String IP = "127.0.0.1";
    private static final String PASSWORD_RULE = "^(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}$";

    private final AuthenticatedUser admin = new AuthenticatedUser(1, "Admin", UserRole.ADMINISTRATOR);
    private final AuthenticatedUser staff = new AuthenticatedUser(2, "Staff", UserRole.STAFF);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private UserRepository userRepository;
    private DoctorRepository doctorRepository;
    private StaffRepository staffRepository;
    private AuditLogService auditLogService;
    private AccountService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        doctorRepository = mock(DoctorRepository.class);
        staffRepository = mock(StaffRepository.class);
        auditLogService = mock(AuditLogService.class);
        service = new AccountService(userRepository, doctorRepository, staffRepository,
                mock(CaregiverRepository.class), encoder, auditLogService, new AccountProperties("Ecare@2026"));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getUserId() == null) {
                u.setUserId(50);
            }
            return u;
        });
    }

    private User user(int id, UserRole role, String phone, String email) {
        User u = new User();
        u.setUserId(id);
        u.setFullName("Name " + id);
        u.setPhone(phone);
        u.setEmail(email);
        u.setCccd("0123456789" + (10 + id));
        u.setRole(role);
        u.setStatus(UserStatus.Active);
        return u;
    }

    private AccountRequest doctorRequest(String phone, String email, String license) {
        return new AccountRequest(UserRole.DOCTOR, "  Trần   An ", phone, email, "079123456789", "Cardiology", license, "MD", 5,
                "P101", null, null, null, null, null);
    }

    private AccountRequest staffRequest(String phone, String email) {
        return new AccountRequest(UserRole.STAFF, "Staff A", phone, email, "079123456788", null, null, null, null, null, null,
                "Reception", "Coordinator", null, null);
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
    void staffCreatesDoctorWithTemporaryPasswordThatFollowsBr22() {
        CreatedAccountResponse created = service.create(staff, doctorRequest("0912 345 678", "dr@ecare.test", "L-9"), IP);

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        User user = saved.getValue();
        assertThat(user.getFullName()).isEqualTo("Trần An");
        assertThat(user.getPhone()).isEqualTo("0912345678");
        assertThat(user.getRole()).isEqualTo(UserRole.DOCTOR);
        assertThat(user.getStatus()).isEqualTo(UserStatus.Active);
        assertThat(user.getCreatedBy()).isEqualTo(2);
        assertThat(created.temporaryPassword()).matches(PASSWORD_RULE);
        assertThat(encoder.matches(created.temporaryPassword(), user.getPasswordHash())).isTrue();
        verify(doctorRepository).save(any(Doctor.class));
        verify(auditLogService).record(eq(2), eq(AuditLogService.ACCOUNT_CREATE), eq("User"), eq(50L),
                anyString(), eq(IP));
    }

    @Test
    void administratorCreatesStaffButNotDoctor() {
        service.create(admin, staffRequest("0911111111", "s@ecare.test"), IP);
        verify(staffRepository).save(any(Staff.class));

        assertThat(errorOf(() -> service.create(admin, doctorRequest("0922222222", "d@ecare.test", "L-1"), IP)))
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void staffCannotCreateStaffOrAdministrator() {
        assertThat(errorOf(() -> service.create(staff, staffRequest("0911111111", "s@ecare.test"), IP)))
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void refusesUsedPhoneEmailAndLicense() {
        when(userRepository.findByPhone("0912345678")).thenReturn(Optional.of(user(9, UserRole.DOCTOR, "0912345678", "x@x.x")));
        assertThat(errorOf(() -> service.create(staff, doctorRequest("0912345678", "a@ecare.test", "L-1"), IP)))
                .isEqualTo(ErrorCode.PHONE_ALREADY_USED);

        when(userRepository.findByEmailIgnoreCase("used@ecare.test"))
                .thenReturn(Optional.of(user(9, UserRole.DOCTOR, "0900000009", "used@ecare.test")));
        assertThat(errorOf(() -> service.create(staff, doctorRequest("0933333333", "used@ecare.test", "L-1"), IP)))
                .isEqualTo(ErrorCode.EMAIL_ALREADY_USED);

        when(doctorRepository.existsByLicenseNumberIgnoreCase("L-1")).thenReturn(true);
        assertThat(errorOf(() -> service.create(staff, doctorRequest("0944444444", "b@ecare.test", "L-1"), IP)))
                .isEqualTo(ErrorCode.LICENSE_ALREADY_USED);
        verify(userRepository, never()).save(any());
    }

    @Test
    void refusesUsedCccd() {
        when(userRepository.findByCccd("079123456789"))
                .thenReturn(Optional.of(user(9, UserRole.DOCTOR, "0900000009", "x@x.x")));
        assertThat(errorOf(() -> service.create(staff, doctorRequest("0912345678", "a@ecare.test", "L-1"), IP)))
                .isEqualTo(ErrorCode.CCCD_ALREADY_USED);
    }

    @Test
    void listMasksCccdButDetailShowsIt() {
        User doctorUser = user(3, UserRole.DOCTOR, "0900000003", "doctor@ecare.test");
        when(userRepository.findByRoleInOrderByFullNameAsc(any())).thenReturn(List.of(doctorUser));
        when(userRepository.findById(3)).thenReturn(Optional.of(doctorUser));
        when(doctorRepository.findByUser_UserId(3)).thenReturn(Optional.empty());

        assertThat(service.list(UserRole.STAFF, null, null, null).get(0).cccd()).isEqualTo("********8913");
        assertThat(service.get(UserRole.STAFF, 3).account().cccd()).isEqualTo("012345678913");
    }

    @Test
    void refusesMissingRoleDetails() {
        AccountRequest noRoom = new AccountRequest(UserRole.DOCTOR, "Dr A", "0955555555", "e@ecare.test", "079123456787", "Cardiology",
                "L-2", "MD", 5, " ", null, null, null, null, null);
        assertThat(errorOf(() -> service.create(staff, noRoom, IP))).isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @Test
    void listShowsOnlyManagedRolesAndFilters() {
        User doctor = user(3, UserRole.DOCTOR, "0900000003", "doctor@ecare.test");
        User locked = user(4, UserRole.CAREGIVER, "0900000005", "caregiver@ecare.test");
        locked.setStatus(UserStatus.Locked);
        when(userRepository.findByRoleInOrderByFullNameAsc(Set.of(UserRole.DOCTOR, UserRole.CAREGIVER)))
                .thenReturn(List.of(doctor, locked));

        assertThat(service.list(UserRole.STAFF, null, null, null)).hasSize(2);
        assertThat(service.list(UserRole.STAFF, null, UserStatus.Locked, null))
                .extracting(AccountSummary::userId).containsExactly(4);
        assertThat(service.list(UserRole.STAFF, null, null, "DOCTOR@")).extracting(AccountSummary::userId)
                .containsExactly(3);
        // Staff do not manage Staff accounts
        assertThat(service.list(UserRole.STAFF, UserRole.STAFF, null, null)).isEmpty();
    }

    @Test
    void accountOfUnmanagedRoleIsNotFound() {
        when(userRepository.findById(7)).thenReturn(Optional.of(user(7, UserRole.ADMINISTRATOR, "0900000001", "a@a.a")));

        assertThat(errorOf(() -> service.get(UserRole.STAFF, 7))).isEqualTo(ErrorCode.NOT_FOUND);
        assertThat(errorOf(() -> service.setStatus(staff, 7, UserStatus.Locked, IP))).isEqualTo(ErrorCode.NOT_FOUND);
    }

    @Test
    void administratorSeesAndLocksEveryRoleExceptAdministrators() {
        User elderly = user(6, UserRole.ELDERLY, "0900000006", "elderly@ecare.test");
        when(userRepository.findByRoleInOrderByFullNameAsc(Set.of(UserRole.STAFF, UserRole.DOCTOR,
                UserRole.CAREGIVER, UserRole.ELDERLY, UserRole.FAMILY_MEMBER))).thenReturn(List.of(elderly));
        when(userRepository.findById(6)).thenReturn(Optional.of(elderly));
        when(userRepository.findById(7)).thenReturn(Optional.of(user(7, UserRole.ADMINISTRATOR, "0900000001", "a@a.a")));

        assertThat(service.list(UserRole.ADMINISTRATOR, null, null, null)).hasSize(1);
        assertThat(service.list(UserRole.ADMINISTRATOR, UserRole.ADMINISTRATOR, null, null)).isEmpty();
        assertThat(service.get(UserRole.ADMINISTRATOR, 6).account().role()).isEqualTo(UserRole.ELDERLY);
        assertThat(service.setStatus(admin, 6, UserStatus.Locked, IP).account().status()).isEqualTo(UserStatus.Locked);
        // Other administrators stay out of reach, and the Administrator still creates Staff only.
        assertThat(errorOf(() -> service.setStatus(admin, 7, UserStatus.Locked, IP))).isEqualTo(ErrorCode.NOT_FOUND);
        assertThat(errorOf(() -> service.update(admin, 6, doctorRequest("0900000006", "elderly@ecare.test", "L-1"), IP)))
                .isEqualTo(ErrorCode.NOT_FOUND);
    }

    @Test
    void resetPasswordSetsTheDefaultOnlyForManagedRolesAndLogsWithoutPassword() {
        User doctor = user(3, UserRole.DOCTOR, "0900000003", "doctor@ecare.test");
        User staffUser = user(4, UserRole.STAFF, "0900000002", "staff@ecare.test");
        User elderly = user(6, UserRole.ELDERLY, "0900000006", "elderly@ecare.test");
        when(userRepository.findById(3)).thenReturn(Optional.of(doctor));
        when(userRepository.findById(4)).thenReturn(Optional.of(staffUser));
        when(userRepository.findById(6)).thenReturn(Optional.of(elderly));
        String oldHash = doctor.getPasswordHash();

        service.resetPassword(staff, 3, IP);
        assertThat(doctor.getPasswordHash()).isNotEqualTo(oldHash);
        assertThat(encoder.matches("Ecare@2026", doctor.getPasswordHash())).isTrue();
        verify(auditLogService).record(eq(2), eq(AuditLogService.ACCOUNT_PASSWORD_RESET), eq("User"), eq(3L),
                org.mockito.ArgumentMatchers.argThat(d -> !d.contains("Ecare@2026")), eq(IP));

        // The Administrator resets Staff only; Staff reset Doctor and Caregiver only.
        service.resetPassword(admin, 4, IP);
        assertThat(encoder.matches("Ecare@2026", staffUser.getPasswordHash())).isTrue();
        assertThat(errorOf(() -> service.resetPassword(admin, 3, IP))).isEqualTo(ErrorCode.NOT_FOUND);
        assertThat(errorOf(() -> service.resetPassword(admin, 6, IP))).isEqualTo(ErrorCode.NOT_FOUND);
        assertThat(errorOf(() -> service.resetPassword(staff, 4, IP))).isEqualTo(ErrorCode.NOT_FOUND);
    }

    @Test
    void resetPasswordSettingMustFollowBr22() {
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> new AccountProperties("weak"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void lockAndUnlockWriteAudit() {
        User doctor = user(3, UserRole.DOCTOR, "0900000003", "doctor@ecare.test");
        when(userRepository.findById(3)).thenReturn(Optional.of(doctor));

        AccountDetail locked = service.setStatus(staff, 3, UserStatus.Locked, IP);
        assertThat(locked.account().status()).isEqualTo(UserStatus.Locked);
        verify(auditLogService).record(eq(2), eq(AuditLogService.ACCOUNT_LOCK), eq("User"), eq(3L), anyString(), eq(IP));

        service.setStatus(staff, 3, UserStatus.Active, IP);
        verify(auditLogService).record(eq(2), eq(AuditLogService.ACCOUNT_UNLOCK), eq("User"), eq(3L), anyString(), eq(IP));
    }

    @Test
    void updateKeepsRoleAndAllowsOwnPhoneAndLicense() {
        User doctorUser = user(3, UserRole.DOCTOR, "0900000003", "doctor@ecare.test");
        Doctor doctor = new Doctor();
        doctor.setUser(doctorUser);
        doctor.setLicenseNumber("L-1");
        when(userRepository.findById(3)).thenReturn(Optional.of(doctorUser));
        when(userRepository.findByPhone("0900000003")).thenReturn(Optional.of(doctorUser));
        when(doctorRepository.findByUser_UserId(3)).thenReturn(Optional.of(doctor));
        when(doctorRepository.existsByLicenseNumberIgnoreCase("L-1")).thenReturn(true);

        AccountRequest request = new AccountRequest(UserRole.ADMINISTRATOR, "New Name", "0900000003",
                "doctor@ecare.test", "012345678913", "Neurology", "l-1", "PhD", 8, "P202", "bio", null, null, null, null);
        AccountDetail result = service.update(staff, 3, request, IP);

        assertThat(result.account().role()).isEqualTo(UserRole.DOCTOR);
        assertThat(result.account().fullName()).isEqualTo("New Name");
        assertThat(result.doctor().specialty()).isEqualTo("Neurology");
        assertThat(result.doctor().room()).isEqualTo("P202");
    }
}
