package com.ecare.backend.dto.careorder;

public record DoctorPatientOption(
        Integer patientId,
        String patientCode,
        String fullName) {
}
