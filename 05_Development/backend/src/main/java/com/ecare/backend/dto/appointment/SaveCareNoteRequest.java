package com.ecare.backend.dto.appointment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * The doctor's care note after a visit (DR_GhiChu): free text only. The re-examination date is not part of it;
 * it is saved with the appointment result.
 */
public record SaveCareNoteRequest(
        @NotBlank @Size(max = 4000) String frequencyNote) {
}
