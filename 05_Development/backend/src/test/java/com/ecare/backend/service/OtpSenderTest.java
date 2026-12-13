package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;

class OtpSenderTest {

    @SuppressWarnings("unchecked")
    private final ObjectProvider<JavaMailSender> emptyMailProvider = mock(ObjectProvider.class);

    @Test
    void normalizeVietnamPhone_formatsLocalNumbersToE164() {
        assertThat(OtpSender.normalizeVietnamPhone("0973713307")).isEqualTo("+84973713307");
        assertThat(OtpSender.normalizeVietnamPhone("0973 713 307")).isEqualTo("+84973713307");
        assertThat(OtpSender.normalizeVietnamPhone("+84973713307")).isEqualTo("+84973713307");
        assertThat(OtpSender.normalizeVietnamPhone("84973713307")).isEqualTo("+84973713307");
        assertThat(OtpSender.normalizeVietnamPhone("   ")).isNull();
    }

    @Test
    void send_elderlyWithTextBeeConfigured_postsExpectedPayloadAndHeader() throws IOException {
        AtomicReference<String> capturedPath = new AtomicReference<>();
        AtomicReference<String> capturedApiKey = new AtomicReference<>();
        AtomicReference<String> capturedBody = new AtomicReference<>();

        HttpServer server = HttpServer.create(new InetSocketAddress(0), 0);
        server.createContext("/", exchange -> {
            capturedPath.set(exchange.getRequestURI().getPath());
            capturedApiKey.set(exchange.getRequestHeaders().getFirst("x-api-key"));
            capturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] resp = "{\"success\":true}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(201, resp.length);
            exchange.getResponseBody().write(resp);
            exchange.close();
        });
        server.start();

        try {
            int port = server.getAddress().getPort();
            OtpSender sender = new OtpSender(
                    emptyMailProvider,
                    "",
                    "",
                    "http://localhost:" + port + "/api/v1",
                    "test-api-key-999",
                    "device-abc");

            User elderly = new User();
            elderly.setUserId(42);
            elderly.setRole(UserRole.ELDERLY);
            elderly.setPhone("0973713307");

            sender.send(elderly, "654321", 10);

            assertThat(capturedPath.get()).isEqualTo("/api/v1/gateway/devices/device-abc/send-sms");
            assertThat(capturedApiKey.get()).isEqualTo("test-api-key-999");
            assertThat(capturedBody.get()).contains("+84973713307");
            assertThat(capturedBody.get()).contains("654321");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void send_elderlyWithoutTextBeeConfig_fallsBackToLogWithoutError() {
        OtpSender sender = new OtpSender(emptyMailProvider, "", "", "https://api.textbee.dev/api/v1", "", "");
        User elderly = new User();
        elderly.setUserId(43);
        elderly.setRole(UserRole.ELDERLY);
        elderly.setPhone("0973713307");

        sender.send(elderly, "111222", 10);
    }
}
