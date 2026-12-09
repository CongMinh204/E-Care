package com.ecare.backend.dto.live;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReplySymptomReportRequest(@NotBlank @Size(max = 1000) String message) {}
