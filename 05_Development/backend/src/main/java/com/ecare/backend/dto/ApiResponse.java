package com.ecare.backend.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.Map;
import lombok.Builder;

/** Shared JSON envelope for application API responses. */
@JsonInclude(JsonInclude.Include.NON_NULL)
@Builder
public record ApiResponse<T>(
        boolean success,
        String message,
        T payload,
        String code,
        Map<String, String> fieldErrors) {

    public static ApiResponse<Void> failure(String code, String message) {
        return failure(code, message, null);
    }

    public static ApiResponse<Void> failure(String code, String message, Map<String, String> fieldErrors) {
        return new ApiResponse<>(false, message, null, code, fieldErrors);
    }
}
