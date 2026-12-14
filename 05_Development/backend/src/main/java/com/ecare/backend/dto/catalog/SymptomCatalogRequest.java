package com.ecare.backend.dto.catalog;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Create or update a symptom. isActive is ignored on create (a new symptom is active). */
public record SymptomCatalogRequest(
        @NotBlank @Size(max = 200) String name,
        boolean isDangerous,
        boolean isActive) {
}
