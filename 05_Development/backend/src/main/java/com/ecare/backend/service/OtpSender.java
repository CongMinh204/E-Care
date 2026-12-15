package com.ecare.backend.service;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Sends a password reset code (OTP) to the user.
 * - Elderly: by SMS via TextBee Android gateway (ECARE_TEXTBEE_API_KEY & ECARE_TEXTBEE_DEVICE_ID).
 *   When not configured, falls back to logging the code for local development.
 * - Everyone else: by email via SMTP (ECARE_MAIL_HOST), falling back to log in development.
 */
@Service
public class OtpSender {

    private static final Logger log = LoggerFactory.getLogger(OtpSender.class);

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String mailHost;
    private final String from;
    private final String textbeeBaseUrl;
    private final String textbeeApiKey;
    private final String textbeeDeviceId;
    private final HttpClient httpClient;

    public OtpSender(
            ObjectProvider<JavaMailSender> mailSender,
            @Value("${spring.mail.host:}") String mailHost,
            @Value("${ecare.mail.from:}") String from,
            @Value("${ecare.sms.textbee-base-url:https://api.textbee.dev/api/v1}") String textbeeBaseUrl,
            @Value("${ecare.sms.textbee-api-key:}") String textbeeApiKey,
            @Value("${ecare.sms.textbee-device-id:}") String textbeeDeviceId) {
        this.mailSender = mailSender;
        this.mailHost = mailHost;
        this.from = from;
        this.textbeeBaseUrl = textbeeBaseUrl == null ? "" : textbeeBaseUrl.replaceAll("/+$", "");
        this.textbeeApiKey = textbeeApiKey == null ? "" : textbeeApiKey.trim();
        this.textbeeDeviceId = textbeeDeviceId == null ? "" : textbeeDeviceId.trim();
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    /** @param minutes how long the code is valid, only for the text of the message */
    public void send(User user, String otp, int minutes) {
        if (user.getRole() == UserRole.ELDERLY) {
            sendSmsViaTextBee(user, otp, minutes);
            return;
        }
        // Spring creates the mail sender even when the host is empty, so the host is checked here.
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || mailHost.isBlank() || user.getEmail() == null) {
            logInsteadOfSending(user, otp, "no mail server set or the account has no email");
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) {
            message.setFrom(from);
        }
        message.setTo(user.getEmail());
        message.setSubject("E-Care: mã đặt lại mật khẩu");
        message.setText("Mã đặt lại mật khẩu E-Care của bạn là " + otp + ". Mã có hiệu lực " + minutes
                + " phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.");
        sender.send(message);
    }

    private void sendSmsViaTextBee(User user, String otp, int minutes) {
        if (textbeeApiKey.isBlank() || textbeeDeviceId.isBlank() || textbeeBaseUrl.isBlank()) {
            logInsteadOfSending(user, otp, "TextBee SMS is not configured (set ECARE_TEXTBEE_API_KEY & ECARE_TEXTBEE_DEVICE_ID)");
            return;
        }
        String phone = normalizeVietnamPhone(user.getPhone());
        if (phone == null) {
            logInsteadOfSending(user, otp, "user has no valid phone number");
            return;
        }

        // Plain ASCII keeps the OTP message inside a single 160-character SMS segment.
        String smsText = "Ma dat lai mat khau E-Care cua ban la " + otp
                + ". Ma co hieu luc " + minutes + " phut.";
        String jsonBody = "{\"recipients\":[\"" + escapeJson(phone) + "\"],\"message\":\"" + escapeJson(smsText) + "\"}";
        URI endpoint = URI.create(textbeeBaseUrl + "/gateway/devices/" + textbeeDeviceId + "/send-sms");

        HttpRequest request = HttpRequest.newBuilder(endpoint)
                .timeout(Duration.ofSeconds(15))
                .header("Content-Type", "application/json")
                .header("x-api-key", textbeeApiKey)
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                .build();

        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IllegalStateException(
                        "TextBee SMS failed with HTTP " + response.statusCode() + ": " + response.body());
            }
            log.info("Sent password reset SMS via TextBee to user {} ({})", user.getUserId(), phone);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while sending TextBee SMS", ex);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to call TextBee SMS API", ex);
        }
    }

    static String normalizeVietnamPhone(String rawPhone) {
        if (rawPhone == null) {
            return null;
        }
        String cleaned = rawPhone.replaceAll("[\\s\\-.()]", "");
        if (cleaned.isEmpty()) {
            return null;
        }
        if (cleaned.startsWith("+")) {
            return cleaned;
        }
        if (cleaned.startsWith("0")) {
            return "+84" + cleaned.substring(1);
        }
        if (cleaned.startsWith("84") && cleaned.length() >= 10) {
            return "+" + cleaned;
        }
        return cleaned;
    }

    private static String escapeJson(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    // Development only: do not rely on this in production, the code would be readable in the log.
    private void logInsteadOfSending(User user, String otp, String reason) {
        log.warn("Reset code for user {} was NOT sent ({}). DEV ONLY, code: {}", user.getUserId(), reason, otp);
    }
}
