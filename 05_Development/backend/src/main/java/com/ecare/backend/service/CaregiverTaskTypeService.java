package com.ecare.backend.service;

import com.ecare.backend.dto.catalog.CaregiverTaskTypeOption;
import com.ecare.backend.dto.catalog.CaregiverTaskTypeResponse;
import com.ecare.backend.dto.catalog.CreateCaregiverTaskTypeRequest;
import com.ecare.backend.dto.catalog.UpdateCaregiverTaskTypeRequest;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Caregiver service catalog (UC-54). */
@Service
@RequiredArgsConstructor
public class CaregiverTaskTypeService {

    private final CaregiverTaskTypeRepository caregiverTaskTypeRepository;
    private final AuditLogService auditLogService;

    /** Active services by name (compact option for pick lists). */
    @Transactional(readOnly = true)
    public List<CaregiverTaskTypeOption> listActive() {
        return caregiverTaskTypeRepository.findByIsActiveTrueOrderByTaskNameAsc().stream()
                .map(t -> new CaregiverTaskTypeOption(t.getId(), t.getTaskName()))
                .toList();
    }

    /** Active services with full details (duration, description) for mobile booking. */
    @Transactional(readOnly = true)
    public List<CaregiverTaskTypeResponse> listActiveDetailed() {
        return caregiverTaskTypeRepository.findByIsActiveTrueOrderByTaskNameAsc().stream()
                .map(CaregiverTaskTypeResponse::from)
                .toList();
    }

    /** All services for Staff catalog management, optionally filtered by search keyword. */
    @Transactional(readOnly = true)
    public List<CaregiverTaskTypeResponse> listAllForStaff(String search) {
        String keyword = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        return caregiverTaskTypeRepository.findAllByOrderByIdAsc().stream()
                .map(CaregiverTaskTypeResponse::from)
                .filter(item -> keyword.isEmpty()
                        || item.taskName().toLowerCase(Locale.ROOT).contains(keyword)
                        || item.code().toLowerCase(Locale.ROOT).contains(keyword)
                        || (item.description() != null
                                && item.description().toLowerCase(Locale.ROOT).contains(keyword)))
                .toList();
    }

    @Transactional
    public CaregiverTaskTypeResponse create(CreateCaregiverTaskTypeRequest request, CurrentActor actor) {
        CaregiverTaskType entity = new CaregiverTaskType();
        entity.setTaskName(request.taskName().trim());
        entity.setDescription(CareTaskMetadataHelper.encodeCatalogDescription(
                request.hourlyRate(), request.description()));
        entity.setEstimatedDurationMin(
                request.estimatedDurationMin() != null ? request.estimatedDurationMin() : 60);
        entity.setIsActive(true);
        CaregiverTaskType saved = caregiverTaskTypeRepository.save(entity);

        auditLogService.record(
                actor.userId(),
                "MANAGE_TASK_CATALOG",
                "CaregiverTaskType",
                saved.getId().longValue(),
                "Created caregiver task type: " + saved.getTaskName(),
                actor.ipAddress());
        return CaregiverTaskTypeResponse.from(saved);
    }

    @Transactional
    public CaregiverTaskTypeResponse update(Integer id, UpdateCaregiverTaskTypeRequest request, CurrentActor actor) {
        CaregiverTaskType entity = caregiverTaskTypeRepository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_TYPE_NOT_FOUND));

        long effectiveRate = request.hourlyRate() != null
                ? request.hourlyRate()
                : CareTaskMetadataHelper.parseCatalogDescription(entity.getDescription()).hourlyRate();
        int effectiveDuration = request.estimatedDurationMin() != null
                ? request.estimatedDurationMin()
                : entity.getEstimatedDurationMin();

        entity.setTaskName(request.taskName().trim());
        entity.setDescription(CareTaskMetadataHelper.encodeCatalogDescription(
                effectiveRate, request.description()));
        entity.setEstimatedDurationMin(effectiveDuration);
        entity.setIsActive(request.isActive());
        CaregiverTaskType saved = caregiverTaskTypeRepository.save(entity);

        auditLogService.record(
                actor.userId(),
                "MANAGE_TASK_CATALOG",
                "CaregiverTaskType",
                saved.getId().longValue(),
                "Updated caregiver task type: " + saved.getTaskName() + " (active=" + saved.getIsActive() + ")",
                actor.ipAddress());
        return CaregiverTaskTypeResponse.from(saved);
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
