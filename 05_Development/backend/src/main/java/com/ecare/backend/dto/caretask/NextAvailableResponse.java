package com.ecare.backend.dto.caretask;

import java.time.LocalDateTime;

public record NextAvailableResponse(
        Long nextAvailableInMinutes,
        LocalDateTime nextAvailableAt) {
}
