package com.ecare.backend.dto.appointment;

import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * A medical appointment as the patient and family see it, with the result once it is completed and the
 * doctor's care note (recommended frequency, proposed services, suggested re-examination date: only a note).
 */
public record AppointmentResponse(
        Integer appointmentId,
        Integer patientId,
        Integer doctorId,
        String doctorName,
        String specialty,
        String room,
        LocalDateTime start,
        LocalDateTime end,
        String status,
        String findings,
        String conclusion,
        String frequencyNote,
        LocalDate suggestedReexamDate) {

    public static AppointmentResponse from(Appointment appointment) {
        Doctor doctor = appointment.getDoctor();
        return new AppointmentResponse(appointment.getAppointmentId(), appointment.getPatient().getPatientId(),
                doctor.getDoctorId(), doctor.getUser().getFullName(), doctor.getSpecialty(), doctor.getRoom(),
                appointment.getScheduledStart(), appointment.getScheduledEnd(), appointment.getStatus(),
                appointment.getFindings(), appointment.getConclusion(), appointment.getFrequencyNote(),
                appointment.getSuggestedReexamDate());
    }
}
