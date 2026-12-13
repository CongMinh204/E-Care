package com.ecare.backend.service;

import com.ecare.backend.dto.call.CallTokenResponse;
import com.ecare.backend.dto.call.IncomingCallResponse;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.time.Instant;
import java.util.Date;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class CallService {
    private final PatientAccessService access;
    private final PatientRepository patients;
    private final UserRepository users;
    private final Clock clock;
    private final String sid;
    private final String secret;

    // Only unclaimed invitations are held in memory. No call history or phone numbers.
    private record Invitation(CurrentActor doctor, int patientId, int recipient, Instant expiresAt) {}
    private final ConcurrentHashMap<String, Invitation> invitations = new ConcurrentHashMap<>();

    public CallService(PatientAccessService access, PatientRepository patients, UserRepository users,
                       Clock clock, @Value("${STRINGEE_API_KEY_SID:}") String sid,
                       @Value("${STRINGEE_API_KEY_SECRET:}") String secret) {
        this.access = access;
        this.patients = patients;
        this.users = users;
        this.clock = clock;
        this.sid = sid;
        this.secret = secret;
    }

    @Transactional(readOnly = true)
    public CallTokenResponse receive(CurrentActor actor) {
        if (!actor.isElderly() || patients.findByUserId(actor.userId()).isEmpty()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return issue(receiverId(actor.userId()), null);
    }

    @Transactional(readOnly = true)
    public CallTokenResponse start(CurrentActor actor, Integer patientId) {
        var patient = access.findPatientOrThrow(patientId);
        access.requireResponsibleDoctor(actor, patient);
        var recipient = users.findById(patient.getUserId())
                .filter(user -> user.getStatus() == UserStatus.Active && user.getRole() == UserRole.ELDERLY)
                .orElseThrow(() -> new ApiException(ErrorCode.CALL_UNAVAILABLE));
        String caller = "dr" + UUID.randomUUID().toString().replace("-", "");
        var token = issue(caller, receiverId(recipient.getUserId()));
        invitations.put(caller, new Invitation(actor, patientId, recipient.getUserId(),
                clock.instant().plusSeconds(60)));
        return token;
    }

    @Transactional(readOnly = true)
    public IncomingCallResponse claim(CurrentActor actor, String caller) {
        var invite = invitations.get(caller);
        if (!actor.isElderly() || invite == null || invite.recipient() != actor.userId()
                || !clock.instant().isBefore(invite.expiresAt()) || !invitations.remove(caller, invite)) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        var patient = access.findPatientOrThrow(invite.patientId());
        if (!actor.userId().equals(patient.getUserId())) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        var doctor = users.findById(invite.doctor().userId())
                .filter(user -> user.getRole() == UserRole.DOCTOR && user.getStatus() == UserStatus.Active)
                .orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN));
        access.requireResponsibleDoctor(invite.doctor(), patient);
        return new IncomingCallResponse(doctor.getFullName());
    }

    @Scheduled(fixedDelay = 60000)
    public void expireInvitations() {
        Instant now = clock.instant();
        invitations.values().removeIf(invite -> !now.isBefore(invite.expiresAt()));
    }

    // Do not expose sequential E-Care user IDs on the provider network.
    private String receiverId(Integer userId) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(signingKey());
            byte[] digest = mac.doFinal(("elderly:" + userId).getBytes(StandardCharsets.UTF_8));
            return "pt" + HexFormat.of().formatHex(digest, 0, 16);
        } catch (GeneralSecurityException ex) {
            throw new ApiException(ErrorCode.CALL_UNAVAILABLE);
        }
    }

    private SecretKey signingKey() {
        byte[] key = secret.getBytes(StandardCharsets.UTF_8);
        if (sid.isBlank() || secret.isBlank() || key.length < 32) {
            throw new ApiException(ErrorCode.CALL_UNAVAILABLE);
        }
        return Keys.hmacShaKeyFor(key);
    }

    private CallTokenResponse issue(String userId, String to) {
        Instant now = clock.instant();
        String token = Jwts.builder()
                .header().type("JWT").add("cty", "stringee-api;v=1").and()
                .issuer(sid).id(sid + "-" + UUID.randomUUID())
                .issuedAt(Date.from(now)).expiration(Date.from(now.plusSeconds(3600)))
                .claim("userId", userId)
                .signWith(signingKey(), Jwts.SIG.HS256).compact();
        return new CallTokenResponse(token, userId, to);
    }
}
