package com.ecare.backend.config;

import java.net.URI;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public record JitsiProperties(@Value("${ecare.jitsi.base-url:https://meet.jit.si}") String baseUrl) {
    public JitsiProperties {
        try {
            var uri = URI.create(baseUrl);
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null
                    || !uri.getRawPath().isEmpty() || uri.getQuery() != null || uri.getFragment() != null
                    || uri.getPort() > 65535 || uri.getPort() == 0) {
                throw new IllegalArgumentException();
            }
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException("Jitsi base URL must be an HTTPS origin without credentials, path, query or fragment");
        }
    }

    @Override public String toString() { return "JitsiProperties[redacted]"; }
}
