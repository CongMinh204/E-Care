package com.ecare.backend.dto.catalog;

import com.ecare.backend.entity.CaregiverTaskType;

public record CaregiverTaskTypeResponse(
        Integer id,
        String code,
        String taskName,
        String description,
        Integer estimatedDurationMin,
        boolean isActive) {

    public static CaregiverTaskTypeResponse from(CaregiverTaskType entity) {
        String formattedCode = String.format("DV%02d", entity.getId());
        return new CaregiverTaskTypeResponse(
                entity.getId(),
                formattedCode,
                entity.getTaskName(),
                entity.getDescription(),
                entity.getEstimatedDurationMin(),
                Boolean.TRUE.equals(entity.getIsActive()));
    }
}
