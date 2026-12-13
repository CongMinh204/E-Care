package com.ecare.backend.dto.call;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record CallTokenResponse(String token, String userId, String to) {}
