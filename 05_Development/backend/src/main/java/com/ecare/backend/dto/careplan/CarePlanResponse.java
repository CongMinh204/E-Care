package com.ecare.backend.dto.careplan;

import java.time.LocalDate;

public record CarePlanResponse(
        Integer carePlanId,
        Integer patientId,
        Integer doctorId,
        String doctorName,
        String treatmentGoals,
        String dietExerciseNotes,
        LocalDate startDate,
        LocalDate endDate,
        String status
) {
}
