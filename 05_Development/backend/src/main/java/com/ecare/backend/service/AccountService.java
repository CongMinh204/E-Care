package com.ecare.backend.service;

import com.ecare.backend.dto.account.AccountDetail;
import com.ecare.backend.dto.account.AccountRequest;
import com.ecare.backend.dto.account.AccountSummary;
import com.ecare.backend.dto.account.CreatedAccountResponse;
import com.ecare.backend.dto.auth.ProfileResponse.DoctorDetails;
import com.ecare.backend.dto.auth.ProfileResponse.StaffDetails;
import com.ecare.backend.entity.Caregiver;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Nurse;
import com.ecare.backend.entity.Staff;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.NurseRepository;
import com.ecare.backend.repository.StaffRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.security.SecureRandom;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-06 Manage Staff Accounts (Administrator) and UC-64 Manage Employee Accounts (Staff).
 * The Administrator manages Staff accounts; Staff manage Doctor, Nurse and Caregiver accounts.
 * Accounts are locked, never deleted, and the role never changes (BR-03).
 */
@Service
@RequiredArgsConstructor
public class AccountService {

    private static final String TARGET_USER = "User";
    private static final Map<UserRole, Set<UserRole>> MANAGED_ROLES = Map.of(
            UserRole.ADMINISTRATOR, Set.of(UserRole.STAFF),
            UserRole.STAFF, Set.of(UserRole.DOCTOR, UserRole.NURSE, UserRole.CAREGIVER));

    private static final String UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String LOWER = "abcdefghijkmnopqrstuvwxyz";
    private static final String DIGITS = "23456789";
    private static final String SPECIAL = "@#$%&*!?";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final DoctorRepository doctorRepository;
    private final StaffRepository staffRepository;
    private final NurseRepository nurseRepository;
    private final CaregiverRepository caregiverRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditLogService auditLogService;

    /** Accounts the manager may see, filtered by role, status and a search text (name, phone or email). */
    @Transactional(readOnly = true)
    public List<AccountSummary> list(UserRole managerRole, UserRole role, UserStatus status, String query) {
        Set<UserRole> managed = managedRoles(managerRole);
        if (role != null && !managed.contains(role)) {
            return List.of();
        }
        String text = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return userRepository.findByRoleInOrderByFullNameAsc(role != null ? Set.of(role) : managed).stream()
                .filter(u -> status == null || u.getStatus() == status)
                .filter(u -> text.isEmpty() || contains(u.getFullName(), text) || contains(u.getPhone(), text)
                        || contains(u.getEmail(), text))
                .map(AccountSummary::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public AccountDetail get(UserRole managerRole, Integer userId) {
        return detailOf(findManaged(managerRole, userId));
    }

    /** Creates the account with a random temporary password, returned once. */
    @Transactional
    public CreatedAccountResponse create(AuthenticatedUser manager, AccountRequest request, String ipAddress) {
        UserRole role = request.role();
        if (role == null || !managedRoles(manager.role()).contains(role)) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        String phone = AuthService.normalizePhone(request.phone().trim());
        String email = request.email().trim();
        checkPhone(phone, null);
        checkEmail(email, null);
        String cccd = request.cccd().trim();
        checkCccd(cccd, null);
        checkRoleDetails(role, request);
        checkLicense(role, request.licenseNumber(), null);

        String temporaryPassword = generatePassword();
        User user = new User();
        user.setFullName(cleanName(request.fullName()));
        user.setPhone(phone);
        user.setEmail(email);
        user.setCccd(cccd);
        user.setPasswordHash(passwordEncoder.encode(temporaryPassword));
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        user.setCreatedBy(manager.userId());
        userRepository.save(user);
        createRoleRow(user, request);

        auditLogService.record(manager.userId(), AuditLogService.ACCOUNT_CREATE, TARGET_USER,
                user.getUserId().longValue(), "Created " + role.getDbValue() + " account", ipAddress);
        return new CreatedAccountResponse(detailOf(user), temporaryPassword);
    }

    /** Edits name, phone, email and the details of the role. The role and the password are not changed. */
    @Transactional
    public AccountDetail update(AuthenticatedUser manager, Integer userId, AccountRequest request, String ipAddress) {
        User user = findManaged(manager.role(), userId);
        String phone = AuthService.normalizePhone(request.phone().trim());
        String email = request.email().trim();
        checkPhone(phone, user.getUserId());
        checkEmail(email, user.getUserId());
        String cccd = request.cccd().trim();
        checkCccd(cccd, user.getUserId());
        checkRoleDetails(user.getRole(), request);
        checkLicense(user.getRole(), request.licenseNumber(), user.getUserId());

        user.setFullName(cleanName(request.fullName()));
        user.setPhone(phone);
        user.setEmail(email);
        user.setCccd(cccd);
        userRepository.save(user);
        updateRoleRow(user, request);

        auditLogService.record(manager.userId(), AuditLogService.ACCOUNT_UPDATE, TARGET_USER,
                user.getUserId().longValue(), "Updated account", ipAddress);
        return detailOf(user);
    }

    /** Locks or unlocks an account. A locked account loses access at once (the token filter reloads it). */
    @Transactional
    public AccountDetail setStatus(AuthenticatedUser manager, Integer userId, UserStatus status, String ipAddress) {
        User user = findManaged(manager.role(), userId);
        user.setStatus(status);
        userRepository.save(user);
        String action = status == UserStatus.Active ? AuditLogService.ACCOUNT_UNLOCK : AuditLogService.ACCOUNT_LOCK;
        auditLogService.record(manager.userId(), action, TARGET_USER, user.getUserId().longValue(),
                (status == UserStatus.Active ? "Unlocked account " : "Locked account ")
                        + user.getFullName() + " (" + user.getRole().getDbValue() + ", " + user.getPhone() + ")",
                ipAddress);
        return detailOf(user);
    }

    // ---- helpers ----

    private Set<UserRole> managedRoles(UserRole managerRole) {
        Set<UserRole> roles = MANAGED_ROLES.get(managerRole);
        if (roles == null) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return roles;
    }

    /** An account of a role the manager does not manage is treated as not found. */
    private User findManaged(UserRole managerRole, Integer userId) {
        Set<UserRole> managed = managedRoles(managerRole);
        return userRepository.findById(userId)
                .filter(u -> managed.contains(u.getRole()))
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND));
    }

    private static boolean contains(String value, String text) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(text);
    }

    private static String cleanName(String name) {
        String clean = name.trim().replaceAll("\\s+", " ");
        if (clean.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Full name must not be empty");
        }
        return clean;
    }

    private void checkPhone(String phone, Integer ownUserId) {
        userRepository.findByPhone(phone).filter(u -> !u.getUserId().equals(ownUserId)).ifPresent(u -> {
            throw new ApiException(ErrorCode.PHONE_ALREADY_USED);
        });
    }

    private void checkEmail(String email, Integer ownUserId) {
        userRepository.findByEmailIgnoreCase(email).filter(u -> !u.getUserId().equals(ownUserId)).ifPresent(u -> {
            throw new ApiException(ErrorCode.EMAIL_ALREADY_USED);
        });
    }

    private void checkCccd(String cccd, Integer ownUserId) {
        userRepository.findByCccd(cccd).filter(u -> !u.getUserId().equals(ownUserId)).ifPresent(u -> {
            throw new ApiException(ErrorCode.CCCD_ALREADY_USED);
        });
    }

    /** Doctor and Nurse licence numbers are unique. */
    private void checkLicense(UserRole role, String licenseNumber, Integer ownUserId) {
        if (licenseNumber == null || licenseNumber.isBlank()) {
            return;
        }
        String license = licenseNumber.trim();
        if (role == UserRole.DOCTOR) {
            boolean own = ownUserId != null && doctorRepository.findByUser_UserId(ownUserId)
                    .map(d -> d.getLicenseNumber().equalsIgnoreCase(license)).orElse(false);
            if (!own && doctorRepository.existsByLicenseNumberIgnoreCase(license)) {
                throw new ApiException(ErrorCode.LICENSE_ALREADY_USED);
            }
        } else if (role == UserRole.NURSE) {
            boolean own = ownUserId != null && nurseRepository.findByUser_UserId(ownUserId)
                    .map(n -> n.getLicenseNumber().equalsIgnoreCase(license)).orElse(false);
            if (!own && nurseRepository.existsByLicenseNumberIgnoreCase(license)) {
                throw new ApiException(ErrorCode.LICENSE_ALREADY_USED);
            }
        }
    }

    /** Every role has its own required details. */
    private void checkRoleDetails(UserRole role, AccountRequest r) {
        boolean ok = switch (role) {
            case DOCTOR -> filled(r.specialty()) && filled(r.licenseNumber()) && filled(r.qualification())
                    && validYears(r.yearsOfExperience()) && filled(r.room());
            case STAFF -> filled(r.department()) && filled(r.position());
            case NURSE -> filled(r.licenseNumber()) && filled(r.qualification()) && filled(r.specialty())
                    && validYears(r.yearsOfExperience());
            case CAREGIVER -> validYears(r.yearsOfExperience());
            default -> false;
        };
        if (!ok) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Some details of the " + role.getDbValue()
                    + " are missing or invalid");
        }
    }

    private static boolean filled(String value) {
        return value != null && !value.isBlank();
    }

    private static boolean validYears(Integer years) {
        return years != null && years >= 0 && years <= 80;
    }

    private static String trimmed(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private void createRoleRow(User user, AccountRequest r) {
        switch (user.getRole()) {
            case DOCTOR -> {
                Doctor d = new Doctor();
                d.setUser(user);
                fillDoctor(d, r);
                doctorRepository.save(d);
            }
            case STAFF -> {
                Staff s = new Staff();
                s.setUser(user);
                fillStaff(s, r);
                staffRepository.save(s);
            }
            case NURSE -> {
                Nurse n = new Nurse();
                n.setUser(user);
                fillNurse(n, r);
                nurseRepository.save(n);
            }
            case CAREGIVER -> {
                Caregiver c = new Caregiver();
                c.setUser(user);
                fillCaregiver(c, r);
                caregiverRepository.save(c);
            }
            default -> throw new ApiException(ErrorCode.FORBIDDEN);
        }
    }

    private void updateRoleRow(User user, AccountRequest r) {
        Integer id = user.getUserId();
        switch (user.getRole()) {
            case DOCTOR -> doctorRepository.findByUser_UserId(id).ifPresent(d -> {
                fillDoctor(d, r);
                doctorRepository.save(d);
            });
            case STAFF -> staffRepository.findByUser_UserId(id).ifPresent(s -> {
                fillStaff(s, r);
                staffRepository.save(s);
            });
            case NURSE -> nurseRepository.findByUser_UserId(id).ifPresent(n -> {
                fillNurse(n, r);
                nurseRepository.save(n);
            });
            case CAREGIVER -> caregiverRepository.findByUser_UserId(id).ifPresent(c -> {
                fillCaregiver(c, r);
                caregiverRepository.save(c);
            });
            default -> { }
        }
    }

    private static void fillDoctor(Doctor d, AccountRequest r) {
        d.setSpecialty(r.specialty().trim());
        d.setLicenseNumber(r.licenseNumber().trim());
        d.setQualification(r.qualification().trim());
        d.setYearsOfExperience(r.yearsOfExperience());
        d.setRoom(r.room().trim());
        d.setBio(trimmed(r.bio()));
    }

    private static void fillStaff(Staff s, AccountRequest r) {
        s.setDepartment(r.department().trim());
        s.setPosition(r.position().trim());
    }

    private static void fillNurse(Nurse n, AccountRequest r) {
        n.setLicenseNumber(r.licenseNumber().trim());
        n.setQualification(r.qualification().trim());
        n.setSpecialty(r.specialty().trim());
        n.setYearsOfExperience(r.yearsOfExperience());
    }

    private static void fillCaregiver(Caregiver c, AccountRequest r) {
        c.setSkills(trimmed(r.skills()));
        c.setCertifications(trimmed(r.certifications()));
        c.setYearsOfExperience(r.yearsOfExperience());
    }

    private AccountDetail detailOf(User user) {
        Integer id = user.getUserId();
        DoctorDetails doctor = null;
        StaffDetails staff = null;
        AccountDetail.NurseDetails nurse = null;
        AccountDetail.CaregiverDetails caregiver = null;
        switch (user.getRole()) {
            case DOCTOR -> doctor = doctorRepository.findByUser_UserId(id).map(DoctorDetails::from).orElse(null);
            case STAFF -> staff = staffRepository.findByUser_UserId(id).map(StaffDetails::from).orElse(null);
            case NURSE -> nurse = nurseRepository.findByUser_UserId(id)
                    .map(AccountDetail.NurseDetails::from).orElse(null);
            case CAREGIVER -> caregiver = caregiverRepository.findByUser_UserId(id)
                    .map(AccountDetail.CaregiverDetails::from).orElse(null);
            default -> { }
        }
        return new AccountDetail(AccountSummary.fromFull(user), doctor, staff, nurse, caregiver);
    }

    /** 12 characters with an uppercase letter, a lowercase letter, a number and a special character (BR-22). */
    static String generatePassword() {
        String all = UPPER + LOWER + DIGITS + SPECIAL;
        StringBuilder sb = new StringBuilder();
        sb.append(UPPER.charAt(RANDOM.nextInt(UPPER.length())));
        sb.append(LOWER.charAt(RANDOM.nextInt(LOWER.length())));
        sb.append(DIGITS.charAt(RANDOM.nextInt(DIGITS.length())));
        sb.append(SPECIAL.charAt(RANDOM.nextInt(SPECIAL.length())));
        while (sb.length() < 12) {
            sb.append(all.charAt(RANDOM.nextInt(all.length())));
        }
        // Shuffle so the first four characters are not always in the same order
        char[] chars = sb.toString().toCharArray();
        for (int i = chars.length - 1; i > 0; i--) {
            int j = RANDOM.nextInt(i + 1);
            char tmp = chars[i];
            chars[i] = chars[j];
            chars[j] = tmp;
        }
        return new String(chars);
    }
}
