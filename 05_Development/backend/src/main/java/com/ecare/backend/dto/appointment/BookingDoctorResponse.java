package com.ecare.backend.dto.appointment;

import com.ecare.backend.entity.Doctor;

/** A doctor that can be chosen on the booking screen. */
public record BookingDoctorResponse(Integer doctorId, String fullName, String specialty, String room) {

    public static BookingDoctorResponse from(Doctor doctor) {
        return new BookingDoctorResponse(doctor.getDoctorId(), doctor.getUser().getFullName(),
                doctor.getSpecialty(), doctor.getRoom());
    }
}
