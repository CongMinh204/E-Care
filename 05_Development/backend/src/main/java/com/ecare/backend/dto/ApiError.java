package com.ecare.backend.dto;

import com.ecare.backend.exception.ErrorCode;

/** Body of every error response. */
public record ApiError(String code, String message) {

    public static ApiError of(ErrorCode errorCode) {
        return new ApiError(errorCode.name(), errorCode.getDefaultMessage());
    }

    /** The same body as JSON text, for places that write the response by hand (security filters). */
    public String toJson() {
        return "{\"code\":\"" + code + "\",\"message\":\"" + message.replace("\"", "\\\"") + "\"}";
    }
}
