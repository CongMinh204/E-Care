package com.ecare.backend.security;

import com.ecare.backend.entity.User;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import javax.crypto.SecretKey;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/** Creates and checks the JWT access tokens (HS256). The token subject is the user id. */
@Service
public class JwtService {

    private static final Logger log = LoggerFactory.getLogger(JwtService.class);
    private static final int MIN_SECRET_LENGTH = 32;

    private final SecretKey key;
    private final Duration lifetime;

    public JwtService(@Value("${ecare.jwt.secret:}") String secret,
                      @Value("${ecare.jwt.expiration-minutes:480}") long expirationMinutes) {
        if (secret == null || secret.isBlank()) {
            log.warn("ECARE_JWT_SECRET is not set: using a random key, all tokens stop working after a restart.");
            this.key = Jwts.SIG.HS256.key().build();
        } else {
            byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
            if (bytes.length < MIN_SECRET_LENGTH) {
                throw new IllegalStateException("ECARE_JWT_SECRET must have at least " + MIN_SECRET_LENGTH + " characters.");
            }
            this.key = Keys.hmacShaKeyFor(bytes);
        }
        this.lifetime = Duration.ofMinutes(expirationMinutes);
    }

    public IssuedToken issue(User user) {
        Instant now = Instant.now();
        Instant expiresAt = now.plus(lifetime);
        String token = Jwts.builder()
                .subject(String.valueOf(user.getUserId()))
                .claim("role", user.getRole().name())
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiresAt))
                .signWith(key)
                .compact();
        return new IssuedToken(token, expiresAt);
    }

    /** Returns the user id of a valid token; empty when the token is wrong, changed or expired. */
    public Optional<Integer> parseUserId(String token) {
        try {
            String subject = Jwts.parser().verifyWith(key).build()
                    .parseSignedClaims(token)
                    .getPayload()
                    .getSubject();
            return Optional.of(Integer.valueOf(subject));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public record IssuedToken(String token, Instant expiresAt) {
    }
}
