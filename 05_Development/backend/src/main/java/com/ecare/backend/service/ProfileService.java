package com.ecare.backend.service;

import com.ecare.backend.dto.auth.ProfileResponse;
import com.ecare.backend.dto.auth.UpdateProfileRequest;
import com.ecare.backend.dto.auth.UserInfoResponse;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.FamilyMember;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.FamilyMemberRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.StaffRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC-05 Update Personal Profile. */
@Service
@RequiredArgsConstructor
public class ProfileService {

    private static final String TARGET_USER = "User";
    private static final int MAX_NAME_LENGTH = 150;
    private static final int MAX_ADDRESS_LENGTH = 255;
    private static final LocalDate EARLIEST_BIRTH_DATE = LocalDate.of(1900, 1, 1);

    private final UserRepository userRepository;
    private final DoctorRepository doctorRepository;
    private final StaffRepository staffRepository;
    private final PatientRepository patientRepository;
    private final FamilyMemberRepository familyMemberRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final AuditLogService auditLogService;

    /** The account and the details of the role's own table. */
    @Transactional(readOnly = true)
    public ProfileResponse getProfile(AuthenticatedUser principal) {
        User user = findUser(principal);
        return buildResponse(user);
    }

    /**
     * Changes the profile of the logged-in user. Everyone can change the full name (spaces at both ends are
     * removed and repeated spaces inside become one; an empty name or one longer than 150 characters is
     * refused). Besides that:
     * <ul>
     *   <li>Doctor: the bio.</li>
     *   <li>Elderly: email (may be cleared), date of birth, gender, address.</li>
     *   <li>Family Member: email (cannot be cleared) and address (cannot be empty).</li>
     *   <li>Caregiver: email (cannot be cleared).</li>
     * </ul>
     * A field that does not belong to the user's role is ignored, and a field sent as {@code null} stays as it is.
     */
    @Transactional
    public ProfileResponse updateProfile(AuthenticatedUser principal, UpdateProfileRequest request, String ipAddress) {
        String fullName = request.fullName().trim().replaceAll("\\s+", " ");
        if (fullName.isEmpty() || fullName.length() > MAX_NAME_LENGTH) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Full name must be 1 to 150 characters");
        }
        User user = findUser(principal);
        user.setFullName(fullName);
        UserRole role = user.getRole();

        if (role == UserRole.ELDERLY || role == UserRole.FAMILY_MEMBER || role == UserRole.CAREGIVER) {
            changeEmail(user, request.email());
        }
        userRepository.save(user);

        if (role == UserRole.DOCTOR && request.bio() != null) {
            Doctor doctor = doctorRepository.findByUser_UserId(user.getUserId())
                    .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND));
            String bio = request.bio().trim();
            doctor.setBio(bio.isEmpty() ? null : bio);
            doctorRepository.save(doctor);
        } else if (role == UserRole.ELDERLY) {
            changeElderlyDetails(user, request);
        } else if (role == UserRole.FAMILY_MEMBER) {
            changeFamilyAddress(user, request.address());
        }

        auditLogService.record(user.getUserId(), AuditLogService.PROFILE_UPDATE, TARGET_USER,
                user.getUserId().longValue(), "Profile updated", ipAddress);
        return buildResponse(user);
    }

    /** {@code null}: no change. Empty: clears the email (Elderly only). Otherwise the email must be unused. */
    private void changeEmail(User user, String requested) {
        if (requested == null) {
            return;
        }
        String email = requested.trim();
        if (email.isEmpty()) {
            if (user.getRole() != UserRole.ELDERLY) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR, "Email is required for this account");
            }
            user.setEmail(null);
            return;
        }
        userRepository.findByEmailIgnoreCase(email).ifPresent(other -> {
            if (!other.getUserId().equals(user.getUserId())) {
                throw new ApiException(ErrorCode.EMAIL_ALREADY_USED);
            }
        });
        user.setEmail(email);
    }

    private void changeElderlyDetails(User user, UpdateProfileRequest request) {
        Patient patient = patientRepository.findByUserId(user.getUserId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient not found"));
        LocalDate birth = request.dateOfBirth();
        if (birth != null) {
            if (!birth.isBefore(LocalDate.now()) || birth.isBefore(EARLIEST_BIRTH_DATE)) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR, "Date of birth is not valid");
            }
            patient.setDateOfBirth(birth);
        }
        if (request.gender() != null) {
            patient.setGender(request.gender().getDbValue());
        }
        if (request.address() != null) {
            String address = request.address().trim();
            patient.setAddress(address.isEmpty() ? null : address);
        }
        patientRepository.save(patient);
    }

    private void changeFamilyAddress(User user, String requested) {
        if (requested == null) {
            return;
        }
        String address = requested.trim();
        if (address.isEmpty() || address.length() > MAX_ADDRESS_LENGTH) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Address must be 1 to 255 characters");
        }
        FamilyMember member = familyMemberRepository.findByUser_UserId(user.getUserId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Family member not found"));
        member.setAddress(address);
        familyMemberRepository.save(member);
    }

    private User findUser(AuthenticatedUser principal) {
        return userRepository.findById(principal.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
    }

    private ProfileResponse buildResponse(User user) {
        ProfileResponse.DoctorDetails doctor = null;
        ProfileResponse.StaffDetails staff = null;
        ProfileResponse.PersonalDetails personal = null;
        if (user.getRole() == UserRole.DOCTOR) {
            doctor = doctorRepository.findByUser_UserId(user.getUserId())
                    .map(ProfileResponse.DoctorDetails::from).orElse(null);
        } else if (user.getRole() == UserRole.STAFF) {
            staff = staffRepository.findByUser_UserId(user.getUserId())
                    .map(ProfileResponse.StaffDetails::from).orElse(null);
        } else if (user.getRole() == UserRole.ELDERLY) {
            personal = patientRepository.findByUserId(user.getUserId())
                    .map(p -> ProfileResponse.PersonalDetails.of(p,
                            (int) familyLinkRepository.countAcceptedFamilyMembers(p.getPatientId())))
                    .orElse(null);
        } else if (user.getRole() == UserRole.FAMILY_MEMBER) {
            personal = familyMemberRepository.findByUser_UserId(user.getUserId())
                    .map(f -> ProfileResponse.PersonalDetails.of(f,
                            familyLinkRepository.findAcceptedPatients(user.getUserId()).size()))
                    .orElse(null);
        }
        String gender = user.getRole() == UserRole.ELDERLY
                ? patientRepository.findByUserId(user.getUserId()).map(Patient::getGender).orElse(null) : null;
        return new ProfileResponse(UserInfoResponse.from(user, gender), doctor, staff, personal);
    }
}
