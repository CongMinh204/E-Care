package com.ecare.backend.dto.auth;

import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Staff;

/**
 * UC-05 profile screen: the account, plus the details of the role's own table (only read-only except
 * the doctor's bio). {@code doctor} is set for a Doctor, {@code staff} for a Staff, otherwise both are null.
 */
public record ProfileResponse(UserInfoResponse user, DoctorDetails doctor, StaffDetails staff) {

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
}
