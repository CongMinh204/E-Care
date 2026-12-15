package com.ecare.backend.dto.patient;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/** Staff moves patients to another responsible doctor (BR-01). */
public record AssignDoctorRequest(
        @NotEmpty List<@NotNull Integer> patientIds,
        @NotNull Integer newDoctorId) {
}
