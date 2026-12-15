package com.ecare.backend.dto.report;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Patients one doctor is responsible for (ST_BaoCaoBacSiChiTiet). Numbers are as of now. */
public record DoctorPatientsResponse(
        DoctorInfo doctor,
        long managedPatients,
        long followedPatients,
        long inactivePatients,
        long upcomingPatients,
        List<PatientRow> patients) {

    public record DoctorInfo(
            Integer doctorId,
            String doctorName,
            String specialty,
            String room,
            boolean active) {
    }

    /** lastVisit and nextVisit are null when there is none. */
    public record PatientRow(
            Integer patientId,
            String patientCode,
            String fullName,
            String phone,
            String gender,
            LocalDate dateOfBirth,
            String status,
            LocalDateTime lastVisit,
            LocalDateTime nextVisit) {
    }
}
