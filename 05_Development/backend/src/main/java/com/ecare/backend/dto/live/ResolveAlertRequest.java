package com.ecare.backend.dto.live;

import jakarta.validation.constraints.Size;

public record ResolveAlertRequest(@Size(max = 500) String note) {}
