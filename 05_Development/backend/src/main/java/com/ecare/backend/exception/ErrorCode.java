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
