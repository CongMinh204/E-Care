package com.ecare.backend.exception;

import org.springframework.http.HttpStatus;

/**
 * Error codes returned to web and mobile in the shared API response envelope.
 * The apps show their own translated text for each code; the message is for developers.
 */
public enum ErrorCode {
    VALIDATION_ERROR(HttpStatus.BAD_REQUEST, "Some fields are missing or invalid"),
    INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "Wrong phone number, email or password"),
    INVALID_OTP(HttpStatus.BAD_REQUEST, "The code is wrong or has expired"),
    ACCOUNT_LOCKED(HttpStatus.FORBIDDEN, "This account is locked"),
    WRONG_PLATFORM(HttpStatus.FORBIDDEN, "This account cannot log in on this application"),
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "Login required or the session has expired"),
    FORBIDDEN(HttpStatus.FORBIDDEN, "You do not have permission for this action"),
    NOT_FOUND(HttpStatus.NOT_FOUND, "Requested resource was not found"),
    CONFLICT(HttpStatus.CONFLICT, "Operation conflicts with current resource state"),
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
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "User not found"),
    CAREGIVER_TASK_TYPE_NOT_FOUND(HttpStatus.NOT_FOUND, "Caregiver task type not found"),
    CAREGIVER_TASK_NOT_FOUND(HttpStatus.NOT_FOUND, "Caregiver task not found"),
    FAMILY_LINK_NOT_FOUND(HttpStatus.NOT_FOUND, "Family link not found"),
    NO_AVAILABLE_CAREGIVER(HttpStatus.CONFLICT, "No caregiver is available for the selected time slot"),
    NO_AVAILABLE_NURSE(HttpStatus.CONFLICT, "No nurse is available for the selected time slot"),
    TASK_CANNOT_CANCEL(HttpStatus.CONFLICT, "This task can no longer be cancelled"),
    TASK_RESULT_REQUIRED(HttpStatus.BAD_REQUEST, "Task result is required before check-out"),
    INVALID_TASK_STATE(HttpStatus.CONFLICT, "Action is not allowed in the current task state"),
    FAMILY_LINK_ALREADY_EXISTS(HttpStatus.CONFLICT, "A pending or accepted family link already exists"),
    INVALID_FAMILY_LINK_TARGET(HttpStatus.BAD_REQUEST, "Target account cannot be linked with this account"),
    NOT_LINKED_PATIENT(HttpStatus.FORBIDDEN, "You do not have an accepted link with this patient"),
    NOT_RESPONSIBLE_DOCTOR(HttpStatus.FORBIDDEN, "You are not the responsible doctor for this patient"),
    DOSE_OUT_OF_ORDER_WINDOW(HttpStatus.BAD_REQUEST, "Dose is outside the nursing care order window or nurse is not checked in"),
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
