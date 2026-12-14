package com.ecare.backend.service;

import com.ecare.backend.dto.auth.ProfileResponse;
import com.ecare.backend.dto.auth.UpdateProfileRequest;
import com.ecare.backend.dto.auth.UserInfoResponse;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.StaffRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC-05 Update Personal Profile. */
@Service
@RequiredArgsConstructor
public class ProfileService {

    private static final String TARGET_USER = "User";
    private static final int MAX_NAME_LENGTH = 150;

    private final UserRepository userRepository;
    private final DoctorRepository doctorRepository;
    private final StaffRepository staffRepository;
    private final AuditLogService auditLogService;
    private final PatientRepository patientRepository;

    /** The account and the details of the role's own table. */
    @Transactional(readOnly = true)
    public ProfileResponse getProfile(AuthenticatedUser principal) {
        User user = findUser(principal);
        return buildResponse(user);
    }

    /**
     * Changes the full name of the logged-in user, and the bio when the user is a Doctor. Spaces at both ends
     * of the name are removed and repeated spaces inside become one. A name that is empty after that, or longer
     * than 150 characters, is refused. A bio sent by a user who is not a Doctor is ignored.
     */
    @Transactional
    public ProfileResponse updateProfile(AuthenticatedUser principal, UpdateProfileRequest request, String ipAddress) {
        String fullName = request.fullName().trim().replaceAll("\\s+", " ");
        if (fullName.isEmpty() || fullName.length() > MAX_NAME_LENGTH) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Full name must be 1 to 150 characters");
        }
        User user = findUser(principal);
        user.setFullName(fullName);
        userRepository.save(user);

        if (user.getRole() == UserRole.DOCTOR && request.bio() != null) {
            Doctor doctor = doctorRepository.findByUser_UserId(user.getUserId())
                    .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND));
            String bio = request.bio().trim();
            doctor.setBio(bio.isEmpty() ? null : bio);
            doctorRepository.save(doctor);
        }

        auditLogService.record(user.getUserId(), AuditLogService.PROFILE_UPDATE, TARGET_USER,
                user.getUserId().longValue(), "Profile updated", ipAddress);
        return buildResponse(user);
    }

    private User findUser(AuthenticatedUser principal) {
        return userRepository.findById(principal.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
    }

    private ProfileResponse buildResponse(User user) {
        ProfileResponse.DoctorDetails doctor = null;
        ProfileResponse.StaffDetails staff = null;
        if (user.getRole() == UserRole.DOCTOR) {
            doctor = doctorRepository.findByUser_UserId(user.getUserId())
                    .map(ProfileResponse.DoctorDetails::from).orElse(null);
        } else if (user.getRole() == UserRole.STAFF) {
            staff = staffRepository.findByUser_UserId(user.getUserId())
                    .map(ProfileResponse.StaffDetails::from).orElse(null);
        }
        String gender = user.getRole() == UserRole.ELDERLY
                ? patientRepository.findByUserId(user.getUserId()).map(Patient::getGender).orElse(null) : null;
        return new ProfileResponse(UserInfoResponse.from(user, gender), doctor, staff);
    }
}
