package com.ecare.backend.dto.appointment;

import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * One appointment as its doctor sees it: patient, check-in and queue, exam note (UC-26), care note and the
 * medicines prescribed in this visit (UC-18).
 */
public record DoctorAppointmentDetailResponse(
        Integer appointmentId,
        LocalDateTime start,
        LocalDateTime end,
        String status,
        LocalDateTime checkInTime,
        Integer queueNumber,
        LocalDateTime examStartedAt,
        String reason,
        String symptoms,
        ExamVitals vitals,
        String findings,
        String diagnosis,
        String conclusion,
        String advice,
        String frequencyNote,
        LocalDate suggestedReexamDate,
        Integer patientId,
        String patientCode,
        String patientName,
        String gender,
        LocalDate dateOfBirth,
        String patientPhone,
        String doctorName,
        List<PrescriptionItemResponse> medicines,
        /** False when the visit belongs to another doctor: shown read-only. */
        boolean ownVisit) {
}
