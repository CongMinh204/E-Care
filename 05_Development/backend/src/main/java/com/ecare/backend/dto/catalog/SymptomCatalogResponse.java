package com.ecare.backend.dto.catalog;

import com.ecare.backend.entity.Symptom;

/** One symptom in the catalog. "code" is built from the id (TC01, TC02, ...). */
public record SymptomCatalogResponse(
        Integer id, String code, String name, boolean isDangerous, boolean isActive) {

    public static SymptomCatalogResponse from(Symptom s) {
        return new SymptomCatalogResponse(
                s.getId(),
                String.format("TC%02d", s.getId()),
                s.getSymptomName(),
                Boolean.TRUE.equals(s.getIsDangerous()),
                Boolean.TRUE.equals(s.getIsActive()));
    }
}
