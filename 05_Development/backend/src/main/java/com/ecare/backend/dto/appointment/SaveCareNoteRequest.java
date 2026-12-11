package com.ecare.backend.dto.appointment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * The doctor's care note after a visit (DR_GhiChu): recommended frequency, extra note and proposed
 * caregiver services as text, plus a suggested re-examination date. Only a note: nothing is booked.
 */
public record SaveCareNoteRequest(
        @NotBlank @Size(max = 4000) String frequencyNote,
        LocalDate suggestedReexamDate) {
}
