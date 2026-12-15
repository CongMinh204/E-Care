package com.ecare.backend.dto.schedule;

import com.ecare.backend.entity.Doctor;

/** A doctor in the drop-down list of the Staff schedule screen. */
public record DoctorOptionResponse(
        Integer userId,
        String fullName,
        String specialty) {

    public static DoctorOptionResponse from(Doctor doctor) {
        return new DoctorOptionResponse(doctor.getUser().getUserId(), doctor.getUser().getFullName(),
                doctor.getSpecialty());
    }
}
