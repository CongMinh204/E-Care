package com.ecare.backend.dto.caretask;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record NotifyLateArrivalRequest(
        @Min(1) @Max(240) Integer etaMinutes,
        @Size(max = 500) String note) {
}
