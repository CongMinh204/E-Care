package com.ecare.backend.service;

import com.ecare.backend.dto.catalog.CaregiverTaskTypeOption;
import com.ecare.backend.dto.catalog.CaregiverTaskTypeResponse;
import com.ecare.backend.dto.catalog.CreateCaregiverTaskTypeRequest;
import com.ecare.backend.dto.catalog.UpdateCaregiverTaskTypeRequest;
import com.ecare.backend.entity.CaregiverTask;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverTaskRepository;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Caregiver service catalog (UC-54). */
@Service
@RequiredArgsConstructor
public class CaregiverTaskTypeService {

    private static final long MIN_HOURLY_RATE = 10_000L;
    private static final long MAX_HOURLY_RATE = 5_000_000L;
    private static final int MIN_DURATION_MIN = 15;
    private static final int MAX_DURATION_MIN = 720;
    private static final int MAX_DESCRIPTION_LEN = 1000;

    private final CaregiverTaskTypeRepository caregiverTaskTypeRepository;
    private final CaregiverTaskRepository caregiverTaskRepository;
    private final AuditLogService auditLogService;

    /** Active services by name (compact option for pick lists). */
    @Transactional(readOnly = true)
    public List<CaregiverTaskTypeOption> listActive() {
        return caregiverTaskTypeRepository.findByIsActiveTrueOrderByTaskNameAsc().stream()
                .map(t -> new CaregiverTaskTypeOption(t.getId(), t.getTaskName()))
                .toList();
    }

    /** Active services with full details (duration, hourly rate, description) for mobile booking. */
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
        String cleanName = normalizeName(request.taskName());
        long effectiveRate = request.hourlyRate() != null
                ? request.hourlyRate()
                : CareTaskMetadataHelper.DEFAULT_HOURLY_RATE;
        int effectiveDuration = request.estimatedDurationMin() != null
                ? request.estimatedDurationMin()
                : 60;
        String cleanDesc = trimToNull(request.description());

        validateFields(cleanName, effectiveRate, effectiveDuration, cleanDesc, null);

        CaregiverTaskType entity = new CaregiverTaskType();
        entity.setTaskName(cleanName);
        entity.setDescription(CareTaskMetadataHelper.encodeCatalogDescription(effectiveRate, cleanDesc));
        entity.setEstimatedDurationMin(effectiveDuration);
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

        String cleanName = normalizeName(request.taskName());
        long effectiveRate = request.hourlyRate() != null
                ? request.hourlyRate()
                : CareTaskMetadataHelper.parseCatalogDescription(entity.getDescription()).hourlyRate();
        int effectiveDuration = request.estimatedDurationMin() != null
                ? request.estimatedDurationMin()
                : entity.getEstimatedDurationMin();
        String cleanDesc = trimToNull(request.description());

        validateFields(cleanName, effectiveRate, effectiveDuration, cleanDesc, id);

        entity.setTaskName(cleanName);
        entity.setDescription(CareTaskMetadataHelper.encodeCatalogDescription(effectiveRate, cleanDesc));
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

    @Transactional
    public void delete(Integer id, CurrentActor actor) {
        CaregiverTaskType entity = caregiverTaskTypeRepository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_TYPE_NOT_FOUND));

        boolean referencedByFk = caregiverTaskRepository.existsByCaregiverTaskTypeId(id);
        boolean referencedInMultiBooking = !referencedByFk && caregiverTaskRepository.findAll().stream()
                .anyMatch((CaregiverTask task) -> CareTaskMetadataHelper
                        .parseTaskRequestNote(
                                task.getRequestNote(),
                                task.getCaregiverTaskType(),
                                task.getPreferredStart(),
                                task.getPreferredEnd())
                        .serviceIds()
                        .contains(id));

        if (referencedByFk || referencedInMultiBooking) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR,
                    "Dịch vụ \"" + entity.getTaskName()
                            + "\" đã có đơn đặt chăm sóc nên không thể xóa vĩnh viễn. Vui lòng chuyển sang trạng thái 'Ngừng dùng'.");
        }

        String deletedName = entity.getTaskName();
        caregiverTaskTypeRepository.delete(entity);

        auditLogService.record(
                actor.userId(),
                "DELETE_TASK_CATALOG",
                "CaregiverTaskType",
                id.longValue(),
                "Deleted caregiver task type: " + deletedName,
                actor.ipAddress());
    }

    private void validateFields(
            String cleanName, long hourlyRate, int durationMin, String description, Integer excludeId) {
        if (cleanName == null || cleanName.length() < 2 || cleanName.length() > 200) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR, "Tên dịch vụ phải từ 2 đến 200 ký tự.");
        }
        String lower = cleanName.toLowerCase(Locale.ROOT);
        boolean duplicated = caregiverTaskTypeRepository.findAllByOrderByIdAsc().stream()
                .filter(existing -> !Objects.equals(existing.getId(), excludeId))
                .anyMatch(existing -> normalizeName(existing.getTaskName()).toLowerCase(Locale.ROOT).equals(lower));
        if (duplicated) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR,
                    "Dịch vụ \"" + cleanName + "\" đã tồn tại");
        }
        if (hourlyRate < MIN_HOURLY_RATE || hourlyRate > MAX_HOURLY_RATE) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR,
                    "Đơn giá theo giờ phải nằm trong khoảng 10.000đ đến 5.000.000đ.");
        }
        if (durationMin < MIN_DURATION_MIN || durationMin > MAX_DURATION_MIN) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR,
                    "Thời lượng gợi ý phải nằm trong khoảng 15 đến 720 phút.");
        }
        if (description != null && description.length() > MAX_DESCRIPTION_LEN) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR,
                    "Mô tả dịch vụ tối đa 1.000 ký tự.");
        }
    }

    private static String normalizeName(String value) {
        if (value == null) {
            return "";
        }
        return value.trim().replaceAll("\\s+", " ");
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
