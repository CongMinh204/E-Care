package com.ecare.backend.dto.appointment;

import java.time.LocalDate;

/** A patient the logged-in user may book for: the elderly user themself, or a linked patient of a family member. */
public record BookablePatientResponse(Integer patientId, String fullName, LocalDate dateOfBirth, String gender) {
}
