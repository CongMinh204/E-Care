package com.ecare.backend.dto.patient;

import java.time.LocalDate;

public record PatientSummaryResponse(
        Integer patientId,
        String patientCode,
        String fullName,
        String phone,
        LocalDate dateOfBirth,
        String gender,
        Integer responsibleDoctorId,
        String status
) {
}
