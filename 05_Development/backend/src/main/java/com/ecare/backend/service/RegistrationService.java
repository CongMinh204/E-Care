package com.ecare.backend.service;

import com.ecare.backend.dto.auth.RegisterRequest;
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
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * UC-08 Register Account. An elderly user or a family member creates their own account on the mobile app.
 * A new elderly user gets a Patient row with status Inactive: the profile becomes Active only after
 * the first medical appointment (CLAUDE.md, section 6).
 */
@Service
@RequiredArgsConstructor
public class RegistrationService {

    private static final String TARGET_USER = "User";
    private static final LocalDate EARLIEST_BIRTH_DATE = LocalDate.of(1900, 1, 1);

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final FamilyMemberRepository familyMemberRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditLogService auditLogService;
    private final TransactionTemplate transactionTemplate;

    /**
     * Creates the account in one transaction, then writes the audit log. The audit log is written after
     * the commit: it uses its own transaction and points to the new user, which must already be saved.
     */
    public UserInfoResponse register(RegisterRequest request, String ipAddress) {
        User user = transactionTemplate.execute(status -> createAccount(request));
        auditLogService.record(user.getUserId(), AuditLogService.ACCOUNT_REGISTER, TARGET_USER,
                user.getUserId().longValue(), "Registered " + user.getRole().getDbValue() + " account", ipAddress);
        return UserInfoResponse.from(user, user.getRole() == UserRole.ELDERLY
                ? request.gender().getDbValue() : null);
    }

    private User createAccount(RegisterRequest request) {
        UserRole type = request.accountType();
        if (type != UserRole.ELDERLY && type != UserRole.FAMILY_MEMBER) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Only Elderly and Family Member can register");
        }
        String phone = AuthService.normalizePhone(request.phone().trim());
        if (!phone.matches("\\d{10}")) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Phone number must have 10 digits");
        }
        String email = request.email() == null || request.email().isBlank() ? null : request.email().trim();
        String cccd = request.cccd().trim();
        checkTypeFields(type, request, email);

        userRepository.findByPhone(phone).ifPresent(u -> {
            throw new ApiException(ErrorCode.PHONE_ALREADY_USED);
        });
        if (email != null) {
            userRepository.findByEmailIgnoreCase(email).ifPresent(u -> {
                throw new ApiException(ErrorCode.EMAIL_ALREADY_USED);
            });
        }
        userRepository.findByCccd(cccd).ifPresent(u -> {
            throw new ApiException(ErrorCode.CCCD_ALREADY_USED);
        });

        User user = new User();
        user.setFullName(request.fullName().trim().replaceAll("\\s+", " "));
        user.setPhone(phone);
        user.setEmail(email);
        user.setCccd(cccd);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(type);
        user.setStatus(UserStatus.Active);
        userRepository.save(user); // createdBy stays empty: the person registered themselves

        if (type == UserRole.ELDERLY) {
            createPatient(user, request);
        } else {
            FamilyMember member = new FamilyMember();
            member.setUser(user);
            member.setAddress(request.address().trim());
            familyMemberRepository.save(member);
        }
        return user;
    }

    /** Elderly: date of birth and gender. Family Member: email and address. */
    private void checkTypeFields(UserRole type, RegisterRequest r, String email) {
        if (type == UserRole.ELDERLY) {
            LocalDate birth = r.dateOfBirth();
            if (birth == null || r.gender() == null || !birth.isBefore(LocalDate.now())
                    || birth.isBefore(EARLIEST_BIRTH_DATE)) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR, "Date of birth and gender are required");
            }
        } else if (email == null || r.address() == null || r.address().isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Email and address are required");
        }
    }

    private void createPatient(User user, RegisterRequest r) {
        Patient patient = new Patient();
        patient.setUserId(user.getUserId());
        // The patient code is made from the user id, so it is unique without a counter table.
        patient.setPatientCode(String.format("BN%06d", user.getUserId()));
        patient.setDateOfBirth(r.dateOfBirth());
        patient.setGender(r.gender().getDbValue());
        patient.setAddress(r.address() == null || r.address().isBlank() ? null : r.address().trim());
        patient.setStatus("Inactive");
        patientRepository.save(patient);
    }
}
