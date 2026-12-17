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
    MEDICATION_DOSE_OUTSIDE_CONFIRMATION_WINDOW(HttpStatus.CONFLICT,
            "Intake can only be confirmed on the scheduled clinic day and at most five hours early"),
    DUPLICATE_CHRONIC_CONDITION(HttpStatus.CONFLICT, "An active chronic condition with this name already exists"),
    PHONE_ALREADY_USED(HttpStatus.CONFLICT, "This phone number is already used by another account"),
    EMAIL_ALREADY_USED(HttpStatus.CONFLICT, "This email is already used by another account"),
    CCCD_ALREADY_USED(HttpStatus.CONFLICT, "This CCCD is already used by another account"),
    LICENSE_ALREADY_USED(HttpStatus.CONFLICT, "This license number is already used"),
    DOCTOR_NOT_FOUND(HttpStatus.NOT_FOUND, "Doctor not found"),
    NOTIFICATION_NOT_FOUND(HttpStatus.NOT_FOUND, "Notification not found"),
    SLOT_NOT_AVAILABLE(HttpStatus.CONFLICT, "This time slot is no longer available"),
    PATIENT_TIME_CONFLICT(HttpStatus.CONFLICT, "The patient already has an appointment at this time"),
    SHIFT_HAS_APPOINTMENTS(HttpStatus.CONFLICT, "A shift that already has appointments cannot be removed"),
    PRESCRIPTION_TOO_LONG(HttpStatus.BAD_REQUEST, "A medicine can be prescribed for at most 90 days"),
    PATIENT_IN_EXAM(HttpStatus.CONFLICT, "The patient is in exam"),
    SHIFT_IN_PAST(HttpStatus.CONFLICT, "Shifts of days that have passed cannot be changed"),
    APPOINTMENT_NOT_FOUND(HttpStatus.NOT_FOUND, "Appointment not found"),
    APPOINTMENT_NOT_OPEN(HttpStatus.CONFLICT, "Only a booked appointment can be checked in, cancelled or get a result"),
    APPOINTMENT_ALREADY_STARTED(HttpStatus.CONFLICT, "An appointment that has already started cannot be cancelled"),
    CANCEL_TOO_LATE(HttpStatus.CONFLICT, "An appointment can be cancelled only up to 2 hours before it starts"),
    PATIENT_DAY_LIMIT(HttpStatus.CONFLICT, "The patient already has an appointment on this day"),
    PATIENT_UPCOMING_LIMIT(HttpStatus.CONFLICT, "The patient already has the maximum number of upcoming appointments"),
    APPOINTMENT_NOT_COMPLETED(HttpStatus.CONFLICT, "The care note is written after the appointment result"),
    NOT_CHECKED_IN(HttpStatus.CONFLICT, "The patient has not been checked in for this appointment"),
    ALREADY_CHECKED_IN(HttpStatus.CONFLICT, "The patient is already checked in for this appointment"),
    CHECK_IN_NOT_TODAY(HttpStatus.CONFLICT, "Only today's appointments can be checked in"),
    NO_SHOW_TOO_EARLY(HttpStatus.CONFLICT, "A patient can be marked as not coming 30 minutes after the start"),
    EXAM_NOT_STARTED(HttpStatus.CONFLICT, "The doctor has not called the patient in yet"),
    EXAM_INCOMPLETE(HttpStatus.BAD_REQUEST, "Diagnosis and conclusion are needed to complete the visit"),
    REEXAM_DATE_NOT_AFTER_VISIT(HttpStatus.BAD_REQUEST, "The re-examination date must be after the visit"),
    REEXAM_CHOICE_REQUIRED(HttpStatus.BAD_REQUEST, "Choose whether a re-examination is needed"),
    REEXAM_DATE_REQUIRED(HttpStatus.BAD_REQUEST, "A re-examination date is needed"),
    THRESHOLD_INVALID(HttpStatus.BAD_REQUEST, "The alert thresholds are out of range or in the wrong order"),
    DEVICE_NOT_ASSIGNED(HttpStatus.NOT_FOUND, "The watch is not registered or not assigned to a patient"),
    DEVICE_NOT_FOUND(HttpStatus.NOT_FOUND, "Device not found"),
    DEVICE_UID_TAKEN(HttpStatus.CONFLICT, "A device with this code already exists"),
    PATIENT_HAS_DEVICE(HttpStatus.CONFLICT, "The patient already wears another watch"),
    ALERT_NOT_FOUND(HttpStatus.NOT_FOUND, "Alert not found or already handled"),
    SYMPTOM_NOT_FOUND(HttpStatus.NOT_FOUND, "Symptom not found"),
    DUPLICATE_SYMPTOM(HttpStatus.CONFLICT, "A symptom with this name already exists"),
    SYMPTOM_REPORT_NOT_FOUND(HttpStatus.NOT_FOUND, "Symptom report not found"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "User not found"),
    CAREGIVER_TASK_TYPE_NOT_FOUND(HttpStatus.NOT_FOUND, "Caregiver task type not found"),
    CAREGIVER_TASK_NOT_FOUND(HttpStatus.NOT_FOUND, "Caregiver task not found"),
    FAMILY_LINK_NOT_FOUND(HttpStatus.NOT_FOUND, "Family link not found"),
    NO_AVAILABLE_CAREGIVER(HttpStatus.CONFLICT, "No caregiver is available for the selected time slot"),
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
