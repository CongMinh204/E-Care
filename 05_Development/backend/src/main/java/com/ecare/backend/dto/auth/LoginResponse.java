package com.ecare.backend.dto.auth;

import java.time.Instant;

/**
 * @param token     JWT to send as {@code Authorization: Bearer <token>}
 * @param expiresAt when the token stops working
 */
public record LoginResponse(String token, Instant expiresAt, UserInfoResponse user) {
}
