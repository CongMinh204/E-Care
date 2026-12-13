package com.ecare.backend.dto.patient;

import java.time.LocalDate;

public record PatientProfileResponse(
        Integer patientId,
        Integer userId,
        String patientCode,
        String fullName,
        String phone,
        String email,
        LocalDate dateOfBirth,
        String gender,
        String address,
        String emergencyContact,
        String healthBackground,
        Integer responsibleDoctorId,
        String responsibleDoctorName,
        String status,
        int linkedFamilyCount
) {
}
