package com.ecare.backend.dto.account;

import com.ecare.backend.entity.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * UC-06 / UC-64: create or edit an account. {@code role} is needed when creating and ignored when editing
 * (the role never changes, BR-03). The details of the role's own table are checked by the service, because
 * each role needs different ones: Doctor (specialty, licenseNumber, qualification, yearsOfExperience, room, bio),
 * Staff (department, position), Nurse (licenseNumber, qualification, specialty, yearsOfExperience),
 * Caregiver (skills, certifications, yearsOfExperience).
 */
public record AccountRequest(
        UserRole role,
        @NotBlank @Size(max = 150) String fullName,
        @NotBlank @Size(max = 20) String phone,
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Pattern(regexp = "\\d{12}", message = "CCCD must have exactly 12 digits") String cccd,
        @Size(max = 100) String specialty,
        @Size(max = 50) String licenseNumber,
        @Size(max = 200) String qualification,
        Integer yearsOfExperience,
        @Size(max = 50) String room,
        @Size(max = 1000) String bio,
        @Size(max = 100) String department,
        @Size(max = 100) String position,
        @Size(max = 1000) String skills,
        @Size(max = 1000) String certifications) {
}
