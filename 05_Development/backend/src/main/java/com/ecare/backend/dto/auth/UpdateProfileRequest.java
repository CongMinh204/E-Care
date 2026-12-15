package com.ecare.backend.dto.auth;

import com.ecare.backend.dto.auth.RegisterRequest.Gender;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * UC-05 Update Personal Profile. The full name can be changed by everyone; phone and CCCD never change here,
 * and the role never changes (BR-03). {@code bio} is used only for a Doctor.
 *
 * <p>The mobile app also sends {@code email} (Elderly, Family Member, Caregiver), {@code dateOfBirth} and
 * {@code gender} (Elderly) and {@code address} (Elderly, Family Member). A field that is {@code null} is left
 * as it is; an empty email clears the email, which only an Elderly user may do. Fields that do not belong to
 * the user's role are ignored.
 */
public record UpdateProfileRequest(
        @NotBlank @Size(max = 150) String fullName,
        @Size(max = 1000) String bio,
        @Email @Size(max = 255) String email,
        LocalDate dateOfBirth,
        Gender gender,
        @Size(max = 255) String address) {

    /** Name (and bio) only, as the web profile screen sends it. */
    public UpdateProfileRequest(String fullName, String bio) {
        this(fullName, bio, null, null, null, null);
    }
}
