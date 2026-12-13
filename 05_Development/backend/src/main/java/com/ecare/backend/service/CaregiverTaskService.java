package com.ecare.backend.service;

import com.ecare.backend.dto.caretask.CareTaskResponse;
import com.ecare.backend.dto.caretask.CaregiverTaskDetailResponse;
import com.ecare.backend.dto.caretask.ContactPersonDto;
import com.ecare.backend.dto.caretask.CreateCareTaskRequest;
import com.ecare.backend.dto.caretask.NextAvailableResponse;
import com.ecare.backend.dto.caretask.SaveCareTaskResultRequest;
import com.ecare.backend.dto.caretask.StaffCareTaskListResponse;
import com.ecare.backend.entity.Caregiver;
import com.ecare.backend.entity.CaregiverTask;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.entity.ChronicCondition;
import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.MedicalRecord;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverRepository;
import com.ecare.backend.repository.CaregiverTaskRepository;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import com.ecare.backend.repository.ChronicConditionRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.MedicalRecordRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Caregiver task booking, execution, cancellation and staff monitoring (UC-28..34). */
@Service
@RequiredArgsConstructor
public class CaregiverTaskService {

    public static final String STATUS_ASSIGNED = "Assigned";
    public static final String STATUS_IN_PROGRESS = "In Progress";
    public static final String STATUS_COMPLETED = "Completed";
    public static final String STATUS_CANCELLED = "Cancelled";

    private static final List<String> BUSY_STATUSES = List.of(STATUS_ASSIGNED, STATUS_IN_PROGRESS);
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final DateTimeFormatter HOUR_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private final CaregiverTaskRepository caregiverTaskRepository;
    private final CaregiverTaskTypeRepository caregiverTaskTypeRepository;
    private final CaregiverRepository caregiverRepository;
    private final PatientRepository patientRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final UserRepository userRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final ChronicConditionRepository chronicConditionRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    @Transactional
    public synchronized CareTaskResponse createTask(CreateCareTaskRequest request, CurrentActor actor) {
        ensureElderlyOrFamily(actor);

        Patient patient = resolveTargetPatient(request.patientId(), actor);
        List<Integer> selectedIds = resolveSelectedServiceIds(request);
        List<CaregiverTaskType> selectedTypes = new ArrayList<>();
        Map<Integer, CaregiverTaskType> typeMap = new HashMap<>();
        for (Integer typeId : selectedIds) {
            CaregiverTaskType type = caregiverTaskTypeRepository.findById(typeId)
                    .filter(t -> Boolean.TRUE.equals(t.getIsActive()))
                    .orElseThrow(() -> new ApiException(
                            ErrorCode.CAREGIVER_TASK_TYPE_NOT_FOUND, "Selected service is not active"));
            selectedTypes.add(type);
            typeMap.put(type.getId(), type);
        }
        CaregiverTaskType primaryType = selectedTypes.get(0);

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime reqStart = request.preferredStart();
        if (reqStart == null || reqStart.isBefore(now.minusMinutes(1))) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Start time must be in the present or future");
        }

        // User chooses custom rental duration; fallback to primary service duration if preferredEnd omitted.
        LocalDateTime reqEnd = request.preferredEnd() != null
                ? request.preferredEnd()
                : reqStart.plusMinutes(primaryType.getEstimatedDurationMin());
        if (!reqEnd.isAfter(reqStart)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "End time must be after start time");
        }
        long durationMinutes = Duration.between(reqStart, reqEnd).toMinutes();
        if (durationMinutes < 30 || durationMinutes > 12L * 60L) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR, "Rental duration must be between 30 minutes and 12 hours");
        }

        long hourlyRateTotal = selectedTypes.stream()
                .mapToLong(t -> CareTaskMetadataHelper.parseCatalogDescription(t.getDescription()).hourlyRate())
                .sum();
        long estimatedCost = CareTaskMetadataHelper.computeCost(hourlyRateTotal, reqStart, reqEnd);

        Caregiver assigned = autoAssignCaregiver(reqStart, reqEnd, now);
        User requester = userRepository.findById(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));

        CaregiverTask task = new CaregiverTask();
        task.setPatient(patient);
        task.setCaregiverTaskType(primaryType);
        task.setRequestedBy(requester);
        task.setAssignedCaregiver(assigned);
        task.setPreferredStart(reqStart);
        task.setPreferredEnd(reqEnd);
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                selectedIds, hourlyRateTotal, estimatedCost, request.requestNote()));
        task.setStatus(STATUS_ASSIGNED);
        CaregiverTask saved = caregiverTaskRepository.save(task);

        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();
        String combinedTitle = selectedTypes.stream()
                .map(CaregiverTaskType::getTaskName)
                .collect(Collectors.joining(", "));

        notificationService.send(
                assigned.getUser().getUserId(),
                "CAREGIVER_TASK_ASSIGNED",
                "Công việc chăm sóc mới",
                "Bạn được phân công dịch vụ \"" + combinedTitle + "\" cho " + patientName
                        + " lúc " + reqStart.format(TIME_FMT) + ".",
                "CaregiverTask",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "CREATE_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Created task types=" + combinedTitle + ", hourlyRate=" + hourlyRateTotal
                        + ", estimatedCost=" + estimatedCost + ", caregiverId=" + assigned.getId(),
                actor.ipAddress());

        return toResponse(saved, patientName, typeMap);
    }

    @Transactional(readOnly = true)
    public List<CareTaskResponse> listForElderlyOrFamily(Integer patientId, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        Patient patient = resolveTargetPatient(patientId, actor);
        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();

        List<CaregiverTask> tasks = caregiverTaskRepository.findByPatientIdOrderByPreferredStartDesc(patient.getPatientId());
        Map<Integer, CaregiverTaskType> typeMap = loadTaskTypesMap(tasks);
        return tasks.stream()
                .map(task -> toResponse(task, patientName, typeMap))
                .toList();
    }

    /** UC-29 / BR-09: Elderly or accepted Family Member cancels a task only before check-in. */
    @Transactional
    public CareTaskResponse cancelTask(Integer taskId, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));

        Patient patient = task.getPatient();
        if (actor.isElderly()) {
            if (!Objects.equals(patient.getUserId(), actor.userId())) {
                throw new ApiException(ErrorCode.FORBIDDEN);
            }
        } else if (!familyLinkRepository.hasAcceptedFamilyLink(actor.userId(), patient.getPatientId())) {
            throw new ApiException(ErrorCode.NOT_LINKED_PATIENT);
        }

        if (!STATUS_ASSIGNED.equals(task.getStatus()) || task.getCheckInTime() != null) {
            throw new ApiException(ErrorCode.TASK_CANNOT_CANCEL);
        }

        task.setStatus(STATUS_CANCELLED);
        CaregiverTask saved = caregiverTaskRepository.save(task);

        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();

        if (saved.getAssignedCaregiver() != null && saved.getAssignedCaregiver().getUser() != null) {
            notificationService.send(
                    saved.getAssignedCaregiver().getUser().getUserId(),
                    "CAREGIVER_TASK_CANCELLED",
                    "Công việc chăm sóc đã bị hủy",
                    "Yêu cầu dịch vụ \"" + saved.getCaregiverTaskType().getTaskName() + "\" cho "
                            + patientName + " lúc " + saved.getPreferredStart().format(TIME_FMT) + " đã bị hủy.",
                    "CaregiverTask",
                    saved.getId().longValue());
        }

        auditLogService.record(
                actor.userId(),
                "CANCEL_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Cancelled caregiver task before check-in",
                actor.ipAddress());

        return toResponse(saved, patientName, loadTaskTypesMap(List.of(saved)));
    }

    /** UC-31: Caregiver views assigned tasks (active = Assigned + In Progress, completed = Completed). */
    @Transactional(readOnly = true)
    public List<CareTaskResponse> listForCaregiver(String tab, CurrentActor actor) {
        Caregiver caregiver = requireCaregiver(actor);
        List<CaregiverTask> tasks = "completed".equalsIgnoreCase(tab)
                ? caregiverTaskRepository.findByCaregiverAndStatusOrderByCheckOutDesc(caregiver.getId(), STATUS_COMPLETED)
                : caregiverTaskRepository.findByCaregiverAndStatusesOrderByStartAsc(caregiver.getId(), BUSY_STATUSES);

        Map<Integer, User> patientUsers = loadPatientUsers(tasks);
        Map<Integer, CaregiverTaskType> typeMap = loadTaskTypesMap(tasks);
        return tasks.stream()
                .map(task -> toResponse(task, resolvePatientName(task.getPatient(), patientUsers), typeMap))
                .toList();
    }

    /** UC-32: Caregiver views task detail + patient health notes (logs VIEW_PATIENT_CARE_INFO). */
    @Transactional
    public CaregiverTaskDetailResponse getDetailForCaregiver(Integer taskId, CurrentActor actor) {
        Caregiver caregiver = requireCaregiver(actor);
        CaregiverTask task = loadOwnedCaregiverTask(taskId, caregiver.getId());

        auditLogService.record(
                actor.userId(),
                "VIEW_PATIENT_CARE_INFO",
                "Patient",
                task.getPatient().getPatientId().longValue(),
                "Caregiver viewed patient health notes for CaregiverTask #" + task.getId(),
                actor.ipAddress());

        return buildDetailResponse(task);
    }

    /** UC-32: Caregiver requests check-in; Elderly or accepted Family Member confirms to start. */
    @Transactional
    public CaregiverTaskDetailResponse checkIn(Integer taskId, CurrentActor actor) {
        Caregiver caregiver = requireCaregiver(actor);
        CaregiverTask task = loadOwnedCaregiverTask(taskId, caregiver.getId());

        if (!STATUS_ASSIGNED.equals(task.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Only an Assigned task can request check-in");
        }

        LocalDateTime now = LocalDateTime.now().withNano(0);
        if (task.getPreferredStart() != null && now.isBefore(task.getPreferredStart().minusMinutes(60))) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR,
                    "Chỉ có thể gửi yêu cầu check-in trong vòng 60 phút trước giờ hẹn ("
                            + task.getPreferredStart().format(TIME_FMT) + ").");
        }

        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(), meta.hourlyRateTotal(), meta.estimatedCost(), now, null, meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        String caregiverName = caregiver.getUser() != null ? caregiver.getUser().getFullName() : "Người chăm sóc";
        notifyPatientAndFamily(
                saved.getPatient(),
                "CAREGIVER_CHECK_IN_REQUESTED",
                "Người chăm sóc đã đến – Chờ xác nhận Check-in",
                caregiverName + " đã đến thực hiện dịch vụ \"" + saved.getCaregiverTaskType().getTaskName()
                        + "\" lúc " + now.format(HOUR_FMT) + ". Vui lòng mở mục Dịch vụ để xác nhận Check-in.",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "REQUEST_CHECK_IN_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Caregiver requested check-in at " + now,
                actor.ipAddress());

        return buildDetailResponse(saved);
    }

    /** Two-way check-in confirmation by Elderly or accepted Family Member (Assigned -> In Progress). */
    @Transactional
    public CareTaskResponse confirmCheckIn(Integer taskId, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));
        verifyPatientAccess(task.getPatient(), actor);

        if (!STATUS_ASSIGNED.equals(task.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Only an Assigned task can confirm check-in");
        }
        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        if (meta.checkInRequestedAt() == null) {
            throw new ApiException(
                    ErrorCode.INVALID_TASK_STATE, "Người chăm sóc chưa gửi yêu cầu check-in.");
        }

        LocalDateTime now = LocalDateTime.now().withNano(0);
        task.setStatus(STATUS_IN_PROGRESS);
        task.setCheckInTime(now);
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(), meta.hourlyRateTotal(), meta.estimatedCost(), null, null, meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        User patientUser = userRepository.findById(task.getPatient().getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : task.getPatient().getPatientCode();

        if (saved.getAssignedCaregiver() != null && saved.getAssignedCaregiver().getUser() != null) {
            notificationService.send(
                    saved.getAssignedCaregiver().getUser().getUserId(),
                    "CAREGIVER_CHECK_IN_CONFIRMED",
                    "Gia đình đã xác nhận Check-in",
                    "Yêu cầu check-in dịch vụ cho " + patientName + " đã được xác nhận lúc "
                            + now.format(HOUR_FMT) + ". Bạn có thể bắt đầu công việc.",
                    "CaregiverTask",
                    saved.getId().longValue());
        }

        auditLogService.record(
                actor.userId(),
                "CONFIRM_CHECK_IN_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Confirmed caregiver check-in at " + now,
                actor.ipAddress());

        return toResponse(saved, patientName, loadTaskTypesMap(List.of(saved)));
    }

    /** UC-33 / BR-08: Caregiver saves/updates result while In Progress. */
    @Transactional
    public CaregiverTaskDetailResponse saveResult(
            Integer taskId, SaveCareTaskResultRequest request, CurrentActor actor) {
        Caregiver caregiver = requireCaregiver(actor);
        CaregiverTask task = loadOwnedCaregiverTask(taskId, caregiver.getId());

        if (!STATUS_IN_PROGRESS.equals(task.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Result can only be saved while task is In Progress");
        }

        task.setTaskResult(trimToNull(request.taskResult()));
        task.setObservations(trimToNull(request.observations()));
        task.setOptionalMeasurements(trimToNull(request.optionalMeasurements()));
        CaregiverTask saved = caregiverTaskRepository.save(task);
        return buildDetailResponse(saved);
    }

    /** UC-32 / UC-33 / BR-08: Caregiver requests check-out (requires non-empty taskResult); Elderly/Family confirms. */
    @Transactional
    public CaregiverTaskDetailResponse checkOut(Integer taskId, CurrentActor actor) {
        Caregiver caregiver = requireCaregiver(actor);
        CaregiverTask task = loadOwnedCaregiverTask(taskId, caregiver.getId());

        if (!STATUS_IN_PROGRESS.equals(task.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Only an In Progress task can request check-out");
        }
        if (task.getTaskResult() == null || task.getTaskResult().isBlank()) {
            throw new ApiException(ErrorCode.TASK_RESULT_REQUIRED);
        }

        LocalDateTime now = LocalDateTime.now().withNano(0);
        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(), meta.hourlyRateTotal(), meta.estimatedCost(), null, now, meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        String caregiverName = caregiver.getUser() != null ? caregiver.getUser().getFullName() : "Người chăm sóc";
        notifyPatientAndFamily(
                saved.getPatient(),
                "CAREGIVER_CHECK_OUT_REQUESTED",
                "Chờ xác nhận hoàn thành dịch vụ (Check-out)",
                caregiverName + " đã báo hoàn thành dịch vụ \"" + saved.getCaregiverTaskType().getTaskName()
                        + "\" lúc " + now.format(HOUR_FMT) + ". Vui lòng kiểm tra kết quả và bấm xác nhận Check-out.",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "REQUEST_CHECK_OUT_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Caregiver requested check-out at " + now,
                actor.ipAddress());

        return buildDetailResponse(saved);
    }

    /** Two-way check-out confirmation by Elderly or accepted Family Member (In Progress -> Completed). */
    @Transactional
    public CareTaskResponse confirmCheckOut(Integer taskId, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));
        verifyPatientAccess(task.getPatient(), actor);

        if (!STATUS_IN_PROGRESS.equals(task.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Only an In Progress task can confirm check-out");
        }
        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        if (meta.checkOutRequestedAt() == null) {
            throw new ApiException(
                    ErrorCode.INVALID_TASK_STATE, "Người chăm sóc chưa gửi yêu cầu check-out.");
        }

        LocalDateTime now = LocalDateTime.now().withNano(0);
        task.setStatus(STATUS_COMPLETED);
        task.setCheckOutTime(now);
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(), meta.hourlyRateTotal(), meta.estimatedCost(), null, null, meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        User patientUser = userRepository.findById(task.getPatient().getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : task.getPatient().getPatientCode();

        if (saved.getAssignedCaregiver() != null && saved.getAssignedCaregiver().getUser() != null) {
            notificationService.send(
                    saved.getAssignedCaregiver().getUser().getUserId(),
                    "CAREGIVER_CHECK_OUT_CONFIRMED",
                    "Gia đình đã xác nhận hoàn thành công việc",
                    "Dịch vụ chăm sóc cho " + patientName + " đã được xác nhận hoàn thành lúc "
                            + now.format(HOUR_FMT) + ".",
                    "CaregiverTask",
                    saved.getId().longValue());
        }

        auditLogService.record(
                actor.userId(),
                "CONFIRM_CHECK_OUT_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Confirmed caregiver check-out at " + now,
                actor.ipAddress());

        return toResponse(saved, patientName, loadTaskTypesMap(List.of(saved)));
    }

    /** UC-34 (ST_CongViec): Staff monitors all caregiver tasks with KPIs and filters (read-only). */
    @Transactional(readOnly = true)
    public StaffCareTaskListResponse listForStaff(String status, String search) {
        List<CaregiverTask> all = caregiverTaskRepository.findAllDetailedOrderByPreferredStartDesc();
        Map<Integer, User> patientUsers = loadPatientUsers(all);
        Map<Integer, CaregiverTaskType> typeMap = loadTaskTypesMap(all);

        LocalDate today = LocalDate.now();
        long assignedCount = all.stream().filter(t -> STATUS_ASSIGNED.equals(t.getStatus())).count();
        long inProgressCount = all.stream().filter(t -> STATUS_IN_PROGRESS.equals(t.getStatus())).count();
        long completedTodayCount = all.stream()
                .filter(t -> STATUS_COMPLETED.equals(t.getStatus())
                        && t.getCheckOutTime() != null
                        && t.getCheckOutTime().toLocalDate().equals(today))
                .count();

        String statusFilter = status == null ? "" : status.trim();
        String keyword = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);

        List<CareTaskResponse> items = all.stream()
                .filter(t -> statusFilter.isEmpty() || statusFilter.equalsIgnoreCase(t.getStatus()))
                .map(t -> toResponse(t, resolvePatientName(t.getPatient(), patientUsers), typeMap))
                .filter(item -> keyword.isEmpty()
                        || item.taskName().toLowerCase(Locale.ROOT).contains(keyword)
                        || item.patientName().toLowerCase(Locale.ROOT).contains(keyword)
                        || (item.patientCode() != null && item.patientCode().toLowerCase(Locale.ROOT).contains(keyword))
                        || (item.assignedCaregiverName() != null
                                && item.assignedCaregiverName().toLowerCase(Locale.ROOT).contains(keyword)))
                .toList();

        return new StaffCareTaskListResponse(assignedCount, inProgressCount, completedTodayCount, items);
    }

    /** UC-34 (ST_CongViec): Staff views read-only detail of one caregiver task. */
    @Transactional(readOnly = true)
    public CaregiverTaskDetailResponse getDetailForStaff(Integer taskId) {
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));
        return buildDetailResponse(task);
    }

    private Caregiver requireCaregiver(CurrentActor actor) {
        if (!actor.isCaregiver()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return caregiverRepository.findByUser_UserId(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Caregiver profile not found"));
    }

    private CaregiverTask loadOwnedCaregiverTask(Integer taskId, Integer caregiverId) {
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));
        if (task.getAssignedCaregiver() == null
                || !Objects.equals(task.getAssignedCaregiver().getId(), caregiverId)) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return task;
    }

    private void notifyPatientAndFamily(
            Patient patient, String type, String title, String content, Long taskId) {
        notificationService.send(patient.getUserId(), type, title, content, "CaregiverTask", taskId);
        List<FamilyLink> acceptedLinks = familyLinkRepository.findAcceptedByPatientIdOrderByIdAsc(patient.getPatientId());
        for (FamilyLink link : acceptedLinks) {
            if (link.getFamilyMember() != null && link.getFamilyMember().getUser() != null) {
                notificationService.send(
                        link.getFamilyMember().getUser().getUserId(),
                        type,
                        title,
                        content,
                        "CaregiverTask",
                        taskId);
            }
        }
    }

    private CaregiverTaskDetailResponse buildDetailResponse(CaregiverTask task) {
        Patient patient = task.getPatient();
        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();
        String patientPhone = patientUser != null ? patientUser.getPhone() : null;
        User requester = task.getRequestedBy();
        String requesterName = requester != null ? requester.getFullName() : null;
        String requesterPhone = requester != null ? requester.getPhone() : null;

        List<ContactPersonDto> familyContacts = familyLinkRepository
                .findAcceptedByPatientIdOrderByIdAsc(patient.getPatientId())
                .stream()
                .filter(link -> link.getFamilyMember() != null && link.getFamilyMember().getUser() != null)
                .map(link -> {
                    User fmUser = link.getFamilyMember().getUser();
                    String rel = link.getRelationship() != null && !link.getRelationship().isBlank()
                            ? link.getRelationship()
                            : "Người thân";
                    if (link.isPrimaryContact()) {
                        rel = rel + " (Liên hệ chính)";
                    }
                    return new ContactPersonDto(fmUser.getFullName(), fmUser.getPhone(), rel);
                })
                .toList();

        Integer age = patient.getDateOfBirth() != null
                ? Period.between(patient.getDateOfBirth(), LocalDate.now()).getYears()
                : null;

        MedicalRecord record = medicalRecordRepository.findByPatientPatientId(patient.getPatientId()).orElse(null);
        String allergies = record != null ? record.getAllergies() : null;
        List<String> activeConditions = record == null
                ? List.of()
                : chronicConditionRepository
                        .findByMedicalRecordMedicalRecordIdAndStatus(record.getMedicalRecordId(), "Active")
                        .stream()
                        .map(ChronicCondition::getConditionName)
                        .toList();

        Caregiver cg = task.getAssignedCaregiver();
        Map<Integer, CaregiverTaskType> typeMap = loadTaskTypesMap(List.of(task));
        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        List<String> serviceNames = resolveServiceNames(meta.serviceIds(), task.getCaregiverTaskType(), typeMap);
        String combinedTitle = String.join(", ", serviceNames);
        double durationHours = CareTaskMetadataHelper.computeDurationHours(task.getPreferredStart(), task.getPreferredEnd());

        return new CaregiverTaskDetailResponse(
                task.getId(),
                patient.getPatientId(),
                patientName,
                patient.getPatientCode(),
                age,
                patient.getAddress(),
                patientPhone,
                requesterName,
                requesterPhone,
                familyContacts,
                allergies,
                activeConditions,
                task.getCaregiverTaskType().getId(),
                combinedTitle,
                task.getCaregiverTaskType().getEstimatedDurationMin(),
                meta.serviceIds(),
                serviceNames,
                meta.hourlyRateTotal(),
                durationHours,
                meta.estimatedCost(),
                cg != null ? cg.getId() : null,
                cg != null && cg.getUser() != null ? cg.getUser().getFullName() : null,
                task.getPreferredStart(),
                task.getPreferredEnd(),
                meta.cleanNote(),
                task.getStatus(),
                meta.checkInRequestedAt(),
                task.getCheckInTime(),
                meta.checkOutRequestedAt(),
                task.getCheckOutTime(),
                task.getTaskResult(),
                task.getObservations(),
                task.getOptionalMeasurements());
    }

    private Map<Integer, User> loadPatientUsers(List<CaregiverTask> tasks) {
        Set<Integer> userIds = tasks.stream()
                .map(t -> t.getPatient().getUserId())
                .collect(Collectors.toSet());
        if (userIds.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getUserId, Function.identity()));
    }

    private static String resolvePatientName(Patient patient, Map<Integer, User> users) {
        User u = users.get(patient.getUserId());
        return u != null ? u.getFullName() : patient.getPatientCode();
    }

    private Caregiver autoAssignCaregiver(LocalDateTime reqStart, LocalDateTime reqEnd, LocalDateTime now) {
        List<Caregiver> activeCaregivers = caregiverRepository.findAllByUserStatus(UserStatus.Active);
        if (activeCaregivers.isEmpty()) {
            throw new ApiException(
                    ErrorCode.NO_AVAILABLE_CAREGIVER,
                    ErrorCode.NO_AVAILABLE_CAREGIVER.getDefaultMessage(),
                    new NextAvailableResponse(null, null));
        }

        List<Integer> caregiverIds = activeCaregivers.stream().map(Caregiver::getId).toList();
        Map<Integer, List<CaregiverTask>> tasksByCaregiver = caregiverTaskRepository
                .findByAssignedCaregiverIdInAndStatusIn(caregiverIds, BUSY_STATUSES)
                .stream()
                .collect(Collectors.groupingBy(t -> t.getAssignedCaregiver().getId()));

        LocalDate targetDate = reqStart.toLocalDate();

        List<Caregiver> freeCaregivers = activeCaregivers.stream()
                .filter(cg -> !isBusy(tasksByCaregiver.getOrDefault(cg.getId(), List.of()), reqStart, reqEnd, now))
                .toList();

        if (!freeCaregivers.isEmpty()) {
            return freeCaregivers.stream()
                    .min(Comparator
                            .comparingLong((Caregiver cg) -> countOpenTasksOnDate(
                                    tasksByCaregiver.getOrDefault(cg.getId(), List.of()), targetDate))
                            .thenComparing(Caregiver::getId))
                    .orElseThrow();
        }

        long durationMinutes = Math.max(1L, Duration.between(reqStart, reqEnd).toMinutes());
        LocalDateTime earliestAvailable = null;

        for (Caregiver cg : activeCaregivers) {
            LocalDateTime candidate = computeNextAvailable(
                    tasksByCaregiver.getOrDefault(cg.getId(), List.of()), reqStart, durationMinutes, now);
            if (earliestAvailable == null || candidate.isBefore(earliestAvailable)) {
                earliestAvailable = candidate;
            }
        }

        long waitSeconds = earliestAvailable != null ? Duration.between(reqStart, earliestAvailable).getSeconds() : 60L;
        long waitMinutes = Math.max(1L, (waitSeconds + 59) / 60);

        throw new ApiException(
                ErrorCode.NO_AVAILABLE_CAREGIVER,
                ErrorCode.NO_AVAILABLE_CAREGIVER.getDefaultMessage(),
                new NextAvailableResponse(waitMinutes, earliestAvailable));
    }

    private static boolean isBusy(
            List<CaregiverTask> tasks, LocalDateTime reqStart, LocalDateTime reqEnd, LocalDateTime now) {
        for (CaregiverTask task : tasks) {
            boolean overlaps = task.getPreferredStart().isBefore(reqEnd)
                    && task.getPreferredEnd().isAfter(reqStart);
            if (overlaps) {
                return true;
            }
            if (STATUS_IN_PROGRESS.equals(task.getStatus()) && !reqStart.isAfter(now)) {
                return true;
            }
        }
        return false;
    }

    private static long countOpenTasksOnDate(List<CaregiverTask> tasks, LocalDate date) {
        return tasks.stream()
                .filter(t -> t.getPreferredStart().toLocalDate().equals(date))
                .count();
    }

    private static LocalDateTime computeNextAvailable(
            List<CaregiverTask> tasks, LocalDateTime reqStart, long durationMinutes, LocalDateTime now) {
        LocalDateTime candidateStart = reqStart;
        List<CaregiverTask> sorted = tasks.stream()
                .sorted(Comparator.comparing(CaregiverTask::getPreferredStart))
                .toList();

        for (CaregiverTask task : sorted) {
            LocalDateTime candidateEnd = candidateStart.plusMinutes(durationMinutes);
            boolean overlaps = task.getPreferredStart().isBefore(candidateEnd)
                    && task.getPreferredEnd().isAfter(candidateStart);
            if (overlaps && task.getPreferredEnd().isAfter(candidateStart)) {
                candidateStart = task.getPreferredEnd();
            } else if (STATUS_IN_PROGRESS.equals(task.getStatus()) && !candidateStart.isAfter(now)) {
                LocalDateTime fallbackEnd = task.getPreferredEnd().isAfter(now)
                        ? task.getPreferredEnd()
                        : now.plusMinutes(15);
                if (fallbackEnd.isAfter(candidateStart)) {
                    candidateStart = fallbackEnd;
                }
            }
        }
        return candidateStart;
    }

    private Patient resolveTargetPatient(Integer patientId, CurrentActor actor) {
        if (actor.isElderly()) {
            return patientRepository.findByUserId(actor.userId())
                    .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient profile not found"));
        }
        if (patientId == null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "patientId is required for Family Member");
        }
        if (!familyLinkRepository.hasAcceptedFamilyLink(actor.userId(), patientId)) {
            throw new ApiException(ErrorCode.NOT_LINKED_PATIENT);
        }
        return patientRepository.findById(patientId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient not found"));
    }

    private static List<Integer> resolveSelectedServiceIds(CreateCareTaskRequest request) {
        LinkedHashSet<Integer> ids = new LinkedHashSet<>();
        if (request.caregiverTaskTypeIds() != null) {
            for (Integer id : request.caregiverTaskTypeIds()) {
                if (id != null) {
                    ids.add(id);
                }
            }
        }
        if (ids.isEmpty() && request.caregiverTaskTypeId() != null) {
            ids.add(request.caregiverTaskTypeId());
        }
        if (ids.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Please select at least one service");
        }
        return new ArrayList<>(ids);
    }

    private Map<Integer, CaregiverTaskType> loadTaskTypesMap(List<CaregiverTask> tasks) {
        Set<Integer> neededIds = new HashSet<>();
        Map<Integer, CaregiverTaskType> map = new HashMap<>();
        for (CaregiverTask task : tasks) {
            CaregiverTaskType primary = task.getCaregiverTaskType();
            if (primary != null) {
                map.put(primary.getId(), primary);
            }
            CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                    task.getRequestNote(), primary, task.getPreferredStart(), task.getPreferredEnd());
            for (Integer id : meta.serviceIds()) {
                if (!map.containsKey(id)) {
                    neededIds.add(id);
                }
            }
        }
        if (!neededIds.isEmpty()) {
            for (CaregiverTaskType type : caregiverTaskTypeRepository.findAllById(neededIds)) {
                map.put(type.getId(), type);
            }
        }
        return map;
    }

    private static List<String> resolveServiceNames(
            List<Integer> serviceIds, CaregiverTaskType primary, Map<Integer, CaregiverTaskType> typeMap) {
        List<String> names = new ArrayList<>();
        for (Integer id : serviceIds) {
            CaregiverTaskType type = typeMap.get(id);
            if (type != null) {
                names.add(type.getTaskName());
            }
        }
        if (names.isEmpty() && primary != null) {
            names.add(primary.getTaskName());
        }
        return names;
    }

    private static CareTaskResponse toResponse(
            CaregiverTask task, String patientName, Map<Integer, CaregiverTaskType> typeMap) {
        Caregiver cg = task.getAssignedCaregiver();
        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        List<String> serviceNames = resolveServiceNames(meta.serviceIds(), task.getCaregiverTaskType(), typeMap);
        String combinedTitle = String.join(", ", serviceNames);
        double durationHours = CareTaskMetadataHelper.computeDurationHours(task.getPreferredStart(), task.getPreferredEnd());

        return new CareTaskResponse(
                task.getId(),
                task.getPatient().getPatientId(),
                patientName,
                task.getPatient().getPatientCode(),
                task.getPatient().getAddress(),
                task.getCaregiverTaskType().getId(),
                combinedTitle,
                task.getCaregiverTaskType().getEstimatedDurationMin(),
                meta.serviceIds(),
                serviceNames,
                meta.hourlyRateTotal(),
                durationHours,
                meta.estimatedCost(),
                task.getRequestedBy().getUserId(),
                cg != null ? cg.getId() : null,
                cg != null && cg.getUser() != null ? cg.getUser().getFullName() : null,
                task.getPreferredStart(),
                task.getPreferredEnd(),
                meta.cleanNote(),
                task.getStatus(),
                meta.checkInRequestedAt(),
                task.getCheckInTime(),
                meta.checkOutRequestedAt(),
                task.getCheckOutTime(),
                task.getTaskResult(),
                task.getObservations(),
                task.getOptionalMeasurements());
    }

    private void verifyPatientAccess(Patient patient, CurrentActor actor) {
        if (actor.isElderly()) {
            if (!Objects.equals(patient.getUserId(), actor.userId())) {
                throw new ApiException(ErrorCode.FORBIDDEN);
            }
        } else if (!familyLinkRepository.hasAcceptedFamilyLink(actor.userId(), patient.getPatientId())) {
            throw new ApiException(ErrorCode.NOT_LINKED_PATIENT);
        }
    }

    private static void ensureElderlyOrFamily(CurrentActor actor) {
        if (!actor.isElderly() && !actor.isFamilyMember()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
