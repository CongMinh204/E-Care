package com.ecare.backend.dto.catalog;

import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.service.CareTaskMetadataHelper;

public record CaregiverTaskTypeResponse(
        Integer id,
        String code,
        String taskName,
        String description,
        Integer estimatedDurationMin,
        Long hourlyRate,
        boolean isActive) {

    public static CaregiverTaskTypeResponse from(CaregiverTaskType entity) {
        String formattedCode = String.format("DV%02d", entity.getId());
        CareTaskMetadataHelper.ParsedCatalog parsed =
                CareTaskMetadataHelper.parseCatalogDescription(entity.getDescription());
        return new CaregiverTaskTypeResponse(
                entity.getId(),
                formattedCode,
                entity.getTaskName(),
                parsed.cleanDescription(),
                entity.getEstimatedDurationMin(),
                parsed.hourlyRate(),
                Boolean.TRUE.equals(entity.getIsActive()));
    }
}
