package com.ecare.backend.dto.catalog;

public record MedicineOption(
        Integer medicineId,
        String innName,
        String brandName,
        String viName,
        String strength,
        String defaultUnit,
        String route,
        String displayName
) {
}
