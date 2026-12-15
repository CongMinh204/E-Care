package com.ecare.backend.dto.familylink;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateFamilyLinkRequest(
        @NotBlank @Size(max = 20) String phone,
        @NotBlank @Size(max = 50) String relationship) {
}
