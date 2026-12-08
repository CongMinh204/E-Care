package com.ecare.backend.exception;

import org.springframework.http.HttpStatus;

public enum ErrorCode {
    VALIDATION_ERROR(HttpStatus.BAD_REQUEST, "Some fields are missing or invalid"),
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "Login required or the session has expired"),
    FORBIDDEN(HttpStatus.FORBIDDEN, "You do not have permission for this action"),
    NOT_FOUND(HttpStatus.NOT_FOUND, "Requested resource was not found"),
    CONFLICT(HttpStatus.CONFLICT, "Operation conflicts with current resource state");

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
