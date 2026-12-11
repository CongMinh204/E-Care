package com.ecare.backend.dto.appointment;

import com.ecare.backend.entity.Doctor;
import java.time.LocalDateTime;

/**
 * A doctor that can be chosen on the booking screen.
 *
 * @param nextFreeSlot start of the doctor's earliest free slot in the booking window; null when there is none
 */
public record BookingDoctorResponse(Integer doctorId, String fullName, String specialty, String room,
                                    LocalDateTime nextFreeSlot) {

    public static BookingDoctorResponse from(Doctor doctor, LocalDateTime nextFreeSlot) {
        return new BookingDoctorResponse(doctor.getDoctorId(), doctor.getUser().getFullName(),
                doctor.getSpecialty(), doctor.getRoom(), nextFreeSlot);
    }
}
