package com.ecare.backend.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * UC-05 Update Personal Profile. The full name can be changed by everyone; phone and email are changed by
 * Staff or Administrator, and the role never changes (BR-03). {@code bio} is used only for a Doctor.
 */
public record UpdateProfileRequest(
        @NotBlank @Size(max = 150) String fullName,
        @Size(max = 1000) String bio) {
}
