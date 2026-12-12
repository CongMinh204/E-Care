package com.ecare.backend.dto.appointment;

import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

/**
 * UC-26 Record Appointment Result as an exam note (SOAP): symptoms and history, vital signs, clinical findings,
 * diagnosis, conclusion/plan, advice for the patient and a suggested re-examination date (only a note).
 * {@code complete} false saves a draft; true completes the visit (diagnosis and conclusion are then needed).
 * {@code medicines} is the prescription written in the exam (UC-18): it is created only when the visit is
 * completed, together with the result; a draft does not keep it (the web app keeps it until then).
 */
public record SaveExamRequest(
        @Size(max = 8000) String symptoms,
        @Valid ExamVitals vitals,
        @Size(max = 8000) String findings,
        @Size(max = 1000) String diagnosis,
        @Size(max = 4000) String conclusion,
        @Size(max = 4000) String advice,
        LocalDate suggestedReexamDate,
        boolean complete,
        @Valid List<PrescriptionItemRequest> medicines) {
}
