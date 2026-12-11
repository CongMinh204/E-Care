package com.ecare.backend.dto.account;

import com.ecare.backend.dto.auth.ProfileResponse.DoctorDetails;
import com.ecare.backend.dto.auth.ProfileResponse.StaffDetails;
import com.ecare.backend.entity.Caregiver;
import com.ecare.backend.entity.Nurse;

/** One account with the details of its role: only the one that matches the role is set. */
public record AccountDetail(AccountSummary account, DoctorDetails doctor, StaffDetails staff,
                            NurseDetails nurse, CaregiverDetails caregiver) {

    public record NurseDetails(String licenseNumber, String qualification, String specialty,
                               Integer yearsOfExperience) {
        public static NurseDetails from(Nurse n) {
            return new NurseDetails(n.getLicenseNumber(), n.getQualification(), n.getSpecialty(),
                    n.getYearsOfExperience());
        }
    }

    public record CaregiverDetails(String skills, String certifications, Integer yearsOfExperience) {
        public static CaregiverDetails from(Caregiver c) {
            return new CaregiverDetails(c.getSkills(), c.getCertifications(), c.getYearsOfExperience());
        }
    }
}
