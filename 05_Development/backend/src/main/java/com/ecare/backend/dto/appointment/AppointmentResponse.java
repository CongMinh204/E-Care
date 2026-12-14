package com.ecare.backend.dto.appointment;

import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * A medical appointment as the patient and family see it, with the result once it is completed (a draft of the
 * exam note is never shown; the doctor's notes on symptoms stay with the doctor) and the doctor's care note (recommended frequency, proposed services, suggested re-examination date: only a note).
 * After Staff check the patient in, the check-in time and the queue number of the day are shown too.
 * A completed visit carries the medicines prescribed in it (UC-18).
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
        String reason,
        String findings,
        String diagnosis,
        String conclusion,
        String advice,
        String frequencyNote,
        LocalDate suggestedReexamDate,
        LocalDateTime checkInTime,
        Integer queueNumber,
        List<PrescriptionItemResponse> medicines) {

    public static AppointmentResponse from(Appointment appointment) {
        return from(appointment, List.of());
    }

    public static AppointmentResponse from(Appointment appointment, List<PrescriptionItemResponse> medicines) {
        Doctor doctor = appointment.getDoctor();
        boolean done = "Completed".equals(appointment.getStatus());
        return new AppointmentResponse(appointment.getAppointmentId(), appointment.getPatient().getPatientId(),
                doctor.getDoctorId(), doctor.getUser().getFullName(), doctor.getSpecialty(), doctor.getRoom(),
                appointment.getScheduledStart(), appointment.getScheduledEnd(), appointment.getStatus(),
                appointment.getReason(),
                done ? appointment.getFindings() : null, done ? appointment.getDiagnosis() : null,
                done ? appointment.getConclusion() : null, done ? appointment.getAdvice() : null,
                appointment.getFrequencyNote(),
                appointment.getSuggestedReexamDate(),
                appointment.getCheckInTime(),
                appointment.getQueueNumber(),
                done ? medicines : List.of());
    }
}
