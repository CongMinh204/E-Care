package com.ecare.backend.dto.appointment;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * UC-26 Record Appointment Result as an exam note (SOAP): symptoms and history, vital signs, clinical findings,
 * diagnosis, conclusion/plan, advice for the patient and a suggested re-examination date (only a note).
 * {@code complete} false saves a draft; true completes the visit (diagnosis and conclusion are then needed).
 */
public record SaveExamRequest(
        @Size(max = 8000) String symptoms,
        @Valid ExamVitals vitals,
        @Size(max = 8000) String findings,
        @Size(max = 1000) String diagnosis,
        @Size(max = 4000) String conclusion,
        @Size(max = 4000) String advice,
        LocalDate suggestedReexamDate,
        boolean complete) {
}
