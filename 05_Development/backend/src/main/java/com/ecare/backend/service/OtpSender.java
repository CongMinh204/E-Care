package com.ecare.backend.service;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Sends a password reset code (OTP) to the user.
 * - Elderly: by SMS to the phone number. SMS is not connected yet, so the code is only written to the log.
 * - Everyone else: by email. When no mail server is set (ECARE_MAIL_HOST is empty) or the account has
 *   no email, the code is written to the log instead. That is for development only.
 */
@Service
public class OtpSender {

    private static final Logger log = LoggerFactory.getLogger(OtpSender.class);

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String mailHost;
    private final String from;

    public OtpSender(ObjectProvider<JavaMailSender> mailSender, @Value("${spring.mail.host:}") String mailHost,
                     @Value("${ecare.mail.from:}") String from) {
        this.mailSender = mailSender;
        this.mailHost = mailHost;
        this.from = from;
    }

    /** @param minutes how long the code is valid, only for the text of the message */
    public void send(User user, String otp, int minutes) {
        if (user.getRole() == UserRole.ELDERLY) {
            logInsteadOfSending(user, otp, "SMS is not connected yet");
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

    // Development only: do not rely on this in production, the code would be readable in the log.
    private void logInsteadOfSending(User user, String otp, String reason) {
        log.warn("Reset code for user {} was NOT sent ({}). DEV ONLY, code: {}", user.getUserId(), reason, otp);
    }
}
