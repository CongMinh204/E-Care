package com.ecare.backend.exception;

import org.springframework.http.HttpStatus;

/**
 * Error codes returned to web and mobile in the shared API response envelope.
 * The apps show their own translated text for each code; the message is for developers.
 */
public enum ErrorCode {
    VIDEO_CALL_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "Video calling is not configured"),
    VIDEO_CALL_EXPIRED(HttpStatus.CONFLICT, "Video invitation expired or ended"),
    VIDEO_CALL_BUSY(HttpStatus.CONFLICT, "A participant already has a pending video invitation"),
    VIDEO_CALL_CAPACITY(HttpStatus.SERVICE_UNAVAILABLE, "Video invitation capacity reached"),
    REMINDER_BOOKING_CHANGED(HttpStatus.CONFLICT, "Appointment changed or no longer available"),
    REMINDER_DATE_PAST(HttpStatus.BAD_REQUEST, "Reminder date is in the past"),
    REVIEW_CHANGED(HttpStatus.CONFLICT, "Review changed or no longer belongs to today"),
    REVIEW_VISIT_CHANGED(HttpStatus.CONFLICT, "Completed visit missing or changed"),
    VALIDATION_ERROR(HttpStatus.BAD_REQUEST, "Some fields are missing or invalid"),
    INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "Wrong phone number, email or password"),
    INVALID_OTP(HttpStatus.BAD_REQUEST, "The code is wrong or has expired"),
    ACCOUNT_LOCKED(HttpStatus.FORBIDDEN, "This account is locked"),
    WRONG_PLATFORM(HttpStatus.FORBIDDEN, "This account cannot log in on this application"),
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "Login required or the session has expired"),
    FORBIDDEN(HttpStatus.FORBIDDEN, "You do not have permission for this action"),
    NOT_FOUND(HttpStatus.NOT_FOUND, "Requested resource was not found"),
    CONFLICT(HttpStatus.CONFLICT, "Operation conflicts with current resource state"),
    DUPLICATE_MEDICINE(HttpStatus.CONFLICT, "Duplicate medicine in prescription"),
    MEDICINE_NOT_AVAILABLE(HttpStatus.BAD_REQUEST, "Select an active medicine from the catalog"),
    PRESCRIPTION_MEDICINE_UNRESOLVED(HttpStatus.CONFLICT,
            "An overlapping active prescription contains a legacy medicine without a catalog ID"),
    PRESCRIPTION_END_DATE_TOO_EARLY(HttpStatus.BAD_REQUEST,
            "The prescription end date must not precede any medicine's final scheduled day"),
    MEDICINE_ALREADY_PRESCRIBED(HttpStatus.CONFLICT, "Medicine is already in an active prescription"),
    PRESCRIPTION_NOT_ACTIVE(HttpStatus.CONFLICT, "Only active prescriptions can be updated or stopped"),
    PRESCRIPTION_DIAGNOSIS_LOCKED(HttpStatus.CONFLICT, "The prescription diagnosis cannot be changed"),
    PRESCRIPTION_START_DATE_LOCKED(HttpStatus.CONFLICT, "The prescription start date can no longer be changed"),
    PRESCRIPTION_ITEM_LOCKED(HttpStatus.CONFLICT, "An existing medicine's identity and unit cannot be changed"),
    APPOINTMENT_CANCELLED(HttpStatus.CONFLICT, "Cannot create prescription for a cancelled appointment"),
    APPOINTMENT_NOT_READY_FOR_PRESCRIPTION(HttpStatus.CONFLICT,
            "Appointment must be checked in or completed before creating a prescription"),
    MEDICATION_DOSE_NOT_PENDING(HttpStatus.CONFLICT, "Only pending medication doses can be confirmed"),
    DUPLICATE_CHRONIC_CONDITION(HttpStatus.CONFLICT, "An active chronic condition with this name already exists"),
    DOCTOR_NOT_FOUND(HttpStatus.NOT_FOUND, "Doctor not found"),
    NOTIFICATION_NOT_FOUND(HttpStatus.NOT_FOUND, "Notification not found"),
    SLOT_NOT_AVAILABLE(HttpStatus.CONFLICT, "This time slot is no longer available"),
    PATIENT_TIME_CONFLICT(HttpStatus.CONFLICT, "The patient already has an appointment at this time"),
    SHIFT_HAS_APPOINTMENTS(HttpStatus.CONFLICT, "A shift that already has appointments cannot be removed"),
    APPOINTMENT_NOT_FOUND(HttpStatus.NOT_FOUND, "Appointment not found"),
    APPOINTMENT_NOT_OPEN(HttpStatus.CONFLICT, "Only a booked appointment can be checked in or get a result"),
    APPOINTMENT_NOT_COMPLETED(HttpStatus.CONFLICT, "The care note is written after the appointment result"),
    NOT_CHECKED_IN(HttpStatus.CONFLICT, "The patient has not been checked in for this appointment"),
    ALREADY_CHECKED_IN(HttpStatus.CONFLICT, "The patient is already checked in for this appointment"),
    CHECK_IN_NOT_TODAY(HttpStatus.CONFLICT, "Only today's appointments can be checked in"),
    REEXAM_DATE_NOT_AFTER_VISIT(HttpStatus.BAD_REQUEST, "The re-examination date must be after the visit"),
    DEVICE_NOT_ASSIGNED(HttpStatus.NOT_FOUND, "The watch is not registered or not assigned to a patient"),
    ALERT_NOT_FOUND(HttpStatus.NOT_FOUND, "Alert not found or already handled"),
    SYMPTOM_REPORT_NOT_FOUND(HttpStatus.NOT_FOUND, "Symptom report not found"),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "An unexpected error occurred");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getDefaultMessage() {
        return defaultMessage;
    }
}
