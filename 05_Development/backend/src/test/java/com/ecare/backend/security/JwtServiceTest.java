package com.ecare.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import org.junit.jupiter.api.Test;

class JwtServiceTest {

    private static final String SECRET = "test-secret-with-at-least-32-characters!";

    private static User user(int id) {
        User user = new User();
        user.setUserId(id);
        user.setRole(UserRole.DOCTOR);
        return user;
    }

    @Test
    void issuedTokenGivesBackTheUserId() {
        JwtService jwt = new JwtService(SECRET, 60);
        String token = jwt.issue(user(42)).token();
        assertThat(jwt.parseUserId(token)).contains(42);
    }

    @Test
    void tokenSignedWithAnotherKeyIsRejected() {
        String token = new JwtService("another-secret-with-at-least-32-chars!!", 60).issue(user(1)).token();
        assertThat(new JwtService(SECRET, 60).parseUserId(token)).isEmpty();
    }

    @Test
    void expiredTokenIsRejected() {
        JwtService jwt = new JwtService(SECRET, -1);
        String token = jwt.issue(user(1)).token();
        assertThat(jwt.parseUserId(token)).isEmpty();
    }

    @Test
    void garbageIsRejected() {
        assertThat(new JwtService(SECRET, 60).parseUserId("not-a-token")).isEmpty();
    }

    @Test
    void shortSecretStopsTheStart() {
        assertThatThrownBy(() -> new JwtService("too-short", 60)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void emptySecretUsesARandomKey() {
        JwtService jwt = new JwtService("", 60);
        assertThat(jwt.parseUserId(jwt.issue(user(7)).token())).contains(7);
    }
}
