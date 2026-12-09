package com.ecare.backend.dto.appointment;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

/**
 * UC-10 Book Medical Appointment.
 *
 * @param patientId the patient the appointment is for
 * @param doctorId  the chosen doctor
 * @param start     start of a free slot, as returned by the slot list
 */
public record CreateAppointmentRequest(
        @NotNull Integer patientId,
        @NotNull Integer doctorId,
        @NotNull LocalDateTime start) {
}
