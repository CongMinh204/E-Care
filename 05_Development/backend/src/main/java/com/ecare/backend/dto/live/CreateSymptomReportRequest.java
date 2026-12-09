package com.ecare.backend.dto.live;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/** severity: MILD | MODERATE | SEVERE (anything else becomes MODERATE); dangerous may be left out (false). */
public record CreateSymptomReportRequest(
        @NotEmpty List<String> symptoms,
        String severity,
        Boolean dangerous,
        @Size(max = 500) String note) {}
