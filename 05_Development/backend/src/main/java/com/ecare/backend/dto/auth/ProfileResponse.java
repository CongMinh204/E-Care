package com.ecare.backend.dto.auth;

import com.ecare.backend.dto.auth.RegisterRequest.Gender;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.FamilyMember;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.Staff;
import java.time.LocalDate;

/**
 * UC-05 profile screen: the account, plus the details of the role's own table (only read-only except
 * the doctor's bio). {@code doctor} is set for a Doctor, {@code staff} for a Staff, {@code personal} for an
 * Elderly or Family Member user (mobile profile); otherwise they are null.
 */
public record ProfileResponse(UserInfoResponse user, DoctorDetails doctor, StaffDetails staff,
                              PersonalDetails personal) {

    public record DoctorDetails(String specialty, String licenseNumber, String qualification,
                                Integer yearsOfExperience, String room, String bio) {
        public static DoctorDetails from(Doctor d) {
            return new DoctorDetails(d.getSpecialty(), d.getLicenseNumber(), d.getQualification(),
                    d.getYearsOfExperience(), d.getRoom(), d.getBio());
        }
    }

    public record StaffDetails(String department, String position) {
        public static StaffDetails from(Staff s) {
            return new StaffDetails(s.getDepartment(), s.getPosition());
        }
    }

    /**
     * Details for the mobile profile screen. {@code dateOfBirth} and {@code gender} are set for an Elderly user
     * only; {@code linkedCount} is the number of accepted family links (family members for an Elderly user,
     * linked elderly users for a Family Member).
     */
    public record PersonalDetails(LocalDate dateOfBirth, Gender gender, String address, int linkedCount) {
        public static PersonalDetails of(Patient p, int linkedCount) {
            return new PersonalDetails(p.getDateOfBirth(), Gender.fromDbValue(p.getGender()), p.getAddress(),
                    linkedCount);
        }

        public static PersonalDetails of(FamilyMember f, int linkedCount) {
            return new PersonalDetails(null, null, f.getAddress(), linkedCount);
        }
    }
}
