package com.ecare.backend.dto.appointment;

import java.time.LocalDate;
import java.util.List;

/**
 * A patient the logged-in user may book for: the elderly user themself, or a linked patient of a family member.
 * The booking screen uses the last three values to show the limits before the user picks a time.
 *
 * @param upcomingCount booked appointments of the patient that have not started yet
 * @param maxUpcoming   how many upcoming appointments a patient may have at once
 * @param bookedDates   days (from today) on which the patient already has an appointment; only one per day
 */
public record BookablePatientResponse(Integer patientId, String fullName, LocalDate dateOfBirth, String gender,
                                      int upcomingCount, int maxUpcoming, List<LocalDate> bookedDates) {
}
