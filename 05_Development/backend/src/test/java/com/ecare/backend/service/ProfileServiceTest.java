package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.auth.ProfileResponse;
import com.ecare.backend.dto.auth.UpdateProfileRequest;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.Staff;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.StaffRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ProfileServiceTest {

    private static final String IP = "127.0.0.1";

    private UserRepository userRepository;
    private DoctorRepository doctorRepository;
    private StaffRepository staffRepository;
    private AuditLogService auditLogService;
    private PatientRepository patientRepository;
    private ProfileService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        doctorRepository = mock(DoctorRepository.class);
        staffRepository = mock(StaffRepository.class);
        auditLogService = mock(AuditLogService.class);
        patientRepository = mock(PatientRepository.class);
        service = new ProfileService(userRepository, doctorRepository, staffRepository, auditLogService, patientRepository);
    }

    private User account(int id, UserRole role) {
        User user = new User();
        user.setUserId(id);
        user.setFullName("Sample");
        user.setPhone("0900000003");
        user.setEmail("sample@ecare.test");
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        return user;
    }

    private AuthenticatedUser principal(User user) {
        return new AuthenticatedUser(user.getUserId(), user.getFullName(), user.getRole());
    }

    private Doctor doctorOf(User user) {
        Doctor doctor = new Doctor();
        doctor.setUser(user);
        doctor.setSpecialty("Cardiology");
        doctor.setLicenseNumber("L-1");
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(10);
        doctor.setRoom("P101");
        doctor.setBio("Old bio");
        return doctor;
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
    void trimsAndCollapsesSpacesAndWritesAudit() {
        User staff = account(2, UserRole.STAFF);
        when(userRepository.findById(2)).thenReturn(Optional.of(staff));

        ProfileResponse response = service.updateProfile(principal(staff),
                new UpdateProfileRequest("  Nguyễn \t Văn   An ", null), IP);

        assertThat(response.user().fullName()).isEqualTo("Nguyễn Văn An");
        assertThat(staff.getFullName()).isEqualTo("Nguyễn Văn An");
        verify(userRepository).save(staff);
        verify(auditLogService).record(eq(2), eq(AuditLogService.PROFILE_UPDATE), eq("User"), eq(2L),
                anyString(), eq(IP));
    }

    @Test
    void elderlyProfileUpdateKeepsBothCccdAndGender() {
        User user = account(6, UserRole.ELDERLY);
        user.setCccd("012345678901");
        Patient patient = new Patient();
        patient.setGender("Female");
        when(userRepository.findById(6)).thenReturn(Optional.of(user));
        when(patientRepository.findByUserId(6)).thenReturn(Optional.of(patient));

        var response = service.updateProfile(principal(user), new UpdateProfileRequest("New", null), IP);

        assertThat(response.user().cccd()).isEqualTo("012345678901");
        assertThat(response.user().gender()).isEqualTo("Female");
    }

    @Test
    void keepsPhoneEmailAndRole() {
        User staff = account(2, UserRole.STAFF);
        when(userRepository.findById(2)).thenReturn(Optional.of(staff));

        ProfileResponse response = service.updateProfile(principal(staff), new UpdateProfileRequest("New", null), IP);

        assertThat(response.user().phone()).isEqualTo("0900000003");
        assertThat(response.user().email()).isEqualTo("sample@ecare.test");
        assertThat(response.user().role()).isEqualTo(UserRole.STAFF);
    }

    @Test
    void refusesEmptyOrTooLongName() {
        AuthenticatedUser who = new AuthenticatedUser(3, "Sample", UserRole.DOCTOR);

        assertThat(errorOf(() -> service.updateProfile(who, new UpdateProfileRequest("   ", null), IP)))
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
        assertThat(errorOf(() -> service.updateProfile(who, new UpdateProfileRequest("a".repeat(151), null), IP)))
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
        verify(userRepository, never()).save(any());
    }

    @Test
    void doctorBioIsSavedAndEmptyBioClearsIt() {
        User user = account(3, UserRole.DOCTOR);
        Doctor doctor = doctorOf(user);
        when(userRepository.findById(3)).thenReturn(Optional.of(user));
        when(doctorRepository.findByUser_UserId(3)).thenReturn(Optional.of(doctor));

        ProfileResponse saved = service.updateProfile(principal(user), new UpdateProfileRequest("Dr A", " New bio "), IP);
        assertThat(saved.doctor().bio()).isEqualTo("New bio");
        assertThat(saved.doctor().specialty()).isEqualTo("Cardiology");

        service.updateProfile(principal(user), new UpdateProfileRequest("Dr A", "  "), IP);
        assertThat(doctor.getBio()).isNull();
    }

    @Test
    void bioFromAnotherRoleIsIgnored() {
        User staff = account(2, UserRole.STAFF);
        when(userRepository.findById(2)).thenReturn(Optional.of(staff));

        service.updateProfile(principal(staff), new UpdateProfileRequest("Staff A", "bio"), IP);

        verify(doctorRepository, never()).save(any());
    }

    @Test
    void profileOfStaffHasDepartmentAndPosition() {
        User user = account(2, UserRole.STAFF);
        Staff staff = new Staff();
        staff.setUser(user);
        staff.setDepartment("Reception");
        staff.setPosition("Coordinator");
        when(userRepository.findById(2)).thenReturn(Optional.of(user));
        when(staffRepository.findByUser_UserId(2)).thenReturn(Optional.of(staff));

        ProfileResponse response = service.getProfile(principal(user));

        assertThat(response.staff().department()).isEqualTo("Reception");
        assertThat(response.doctor()).isNull();
    }

    @Test
    void profileOfAdministratorHasNoRoleDetails() {
        User admin = account(1, UserRole.ADMINISTRATOR);
        when(userRepository.findById(1)).thenReturn(Optional.of(admin));

        ProfileResponse response = service.getProfile(principal(admin));

        assertThat(response.doctor()).isNull();
        assertThat(response.staff()).isNull();
    }
}
