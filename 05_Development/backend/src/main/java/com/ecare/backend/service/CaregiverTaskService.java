package com.ecare.backend.service;

import com.ecare.backend.dto.caretask.AvailableCaregiverOption;
import com.ecare.backend.dto.caretask.CareTaskResponse;
import com.ecare.backend.dto.caretask.CaregiverTaskDetailResponse;
import com.ecare.backend.dto.caretask.ContactPersonDto;
import com.ecare.backend.dto.caretask.CreateCareTaskRequest;
import com.ecare.backend.dto.caretask.NextAvailableResponse;
import com.ecare.backend.dto.caretask.NotifyLateArrivalRequest;
import com.ecare.backend.dto.caretask.ReassignCaregiverRequest;
import com.ecare.backend.dto.caretask.SaveCareTaskResultRequest;
import com.ecare.backend.dto.caretask.StaffCancelCareTaskRequest;
import com.ecare.backend.dto.caretask.StaffCareTaskListResponse;
import com.ecare.backend.dto.caretask.SubmitCareTaskFeedbackRequest;
import com.ecare.backend.entity.Caregiver;
import com.ecare.backend.entity.CaregiverTask;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.entity.ChronicCondition;
import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.MedicalRecord;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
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
    public static final long LATE_THRESHOLD_MINUTES = 15L;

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

        boolean requiresCustomNote = selectedTypes.stream()
                .anyMatch(t -> t.getTaskName() != null && t.getTaskName().toLowerCase(Locale.ROOT).contains("khác"));
        if (requiresCustomNote && (request.requestNote() == null || request.requestNote().isBlank())) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR, "Please describe the custom service in the request note");
        }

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

    /** UC-32: Caregiver checks in directly (Assigned -> In Progress) and notifies patient & family. */
    @Transactional
    public CaregiverTaskDetailResponse checkIn(Integer taskId, CurrentActor actor) {
        Caregiver caregiver = requireCaregiver(actor);
        CaregiverTask task = loadOwnedCaregiverTask(taskId, caregiver.getId());

        if (!STATUS_ASSIGNED.equals(task.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Only an Assigned task can check in");
        }

        LocalDateTime now = LocalDateTime.now().withNano(0);
        if (task.getPreferredStart() != null && now.isBefore(task.getPreferredStart().minusMinutes(60))) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR,
                    "Chỉ có thể check-in trong vòng 60 phút trước giờ hẹn ("
                            + task.getPreferredStart().format(TIME_FMT) + ").");
        }

        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        task.setStatus(STATUS_IN_PROGRESS);
        task.setCheckInTime(now);
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(),
                meta.hourlyRateTotal(),
                meta.estimatedCost(),
                null,
                null,
                meta.lateAlertedAt(),
                meta.lateNotifiedAt(),
                meta.feedbackType(),
                meta.feedbackMessage(),
                meta.feedbackSubmittedAt(),
                meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        String caregiverName = caregiver.getUser() != null ? caregiver.getUser().getFullName() : "Người chăm sóc";
        notifyPatientAndFamily(
                saved.getPatient(),
                "CAREGIVER_CHECKED_IN",
                "Người chăm sóc đã Check-in",
                caregiverName + " đã bắt đầu thực hiện dịch vụ \"" + saved.getCaregiverTaskType().getTaskName()
                        + "\" lúc " + now.format(HOUR_FMT)
                        + ". Nếu có vấn đề (chưa thấy đến, trễ giờ...), bạn có thể gửi phản hồi trong mục Dịch vụ.",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "CHECK_IN_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Caregiver checked in at " + now,
                actor.ipAddress());

        return buildDetailResponse(saved);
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

    /** UC-32 / UC-33 / BR-08: Caregiver checks out directly (requires non-empty taskResult) and notifies family. */
    @Transactional
    public CaregiverTaskDetailResponse checkOut(Integer taskId, CurrentActor actor) {
        Caregiver caregiver = requireCaregiver(actor);
        CaregiverTask task = loadOwnedCaregiverTask(taskId, caregiver.getId());

        if (!STATUS_IN_PROGRESS.equals(task.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Only an In Progress task can check out");
        }
        if (task.getTaskResult() == null || task.getTaskResult().isBlank()) {
            throw new ApiException(ErrorCode.TASK_RESULT_REQUIRED);
        }

        LocalDateTime now = LocalDateTime.now().withNano(0);
        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        task.setStatus(STATUS_COMPLETED);
        task.setCheckOutTime(now);
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(),
                meta.hourlyRateTotal(),
                meta.estimatedCost(),
                null,
                null,
                meta.lateAlertedAt(),
                meta.lateNotifiedAt(),
                meta.feedbackType(),
                meta.feedbackMessage(),
                meta.feedbackSubmittedAt(),
                meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        String caregiverName = caregiver.getUser() != null ? caregiver.getUser().getFullName() : "Người chăm sóc";
        notifyPatientAndFamily(
                saved.getPatient(),
                "CAREGIVER_CHECKED_OUT",
                "Dịch vụ chăm sóc đã hoàn thành",
                caregiverName + " đã hoàn thành dịch vụ \"" + saved.getCaregiverTaskType().getTaskName()
                        + "\" lúc " + now.format(HOUR_FMT) + ". Bạn có thể xem báo cáo kết quả và gửi phản hồi nếu cần.",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "CHECK_OUT_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Caregiver checked out at " + now,
                actor.ipAddress());

        return buildDetailResponse(saved);
    }

    /** Optional customer feedback / issue report (e.g. NOT_ARRIVED, LATE, QUALITY_ISSUE, SATISFIED, OTHER). */
    @Transactional
    public CareTaskResponse submitFeedback(
            Integer taskId, SubmitCareTaskFeedbackRequest request, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));
        verifyPatientAccess(task.getPatient(), actor);

        if (STATUS_CANCELLED.equals(task.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Không thể gửi phản hồi cho dịch vụ đã hủy.");
        }

        String normalizedType = normalizeFeedbackType(request.feedbackType());
        String cleanMessage = trimToNull(request.message());
        if ("OTHER".equals(normalizedType) && cleanMessage == null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Vui lòng nhập nội dung phản hồi.");
        }

        LocalDateTime now = LocalDateTime.now().withNano(0);
        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(),
                meta.hourlyRateTotal(),
                meta.estimatedCost(),
                meta.checkInRequestedAt(),
                meta.checkOutRequestedAt(),
                meta.lateAlertedAt(),
                meta.lateNotifiedAt(),
                normalizedType,
                cleanMessage,
                now,
                meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        User patientUser = userRepository.findById(task.getPatient().getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : task.getPatient().getPatientCode();
        User reporter = userRepository.findById(actor.userId()).orElse(null);
        String reporterName = reporter != null ? reporter.getFullName() : "Khách hàng";

        Caregiver cg = saved.getAssignedCaregiver();
        String cgName = cg != null && cg.getUser() != null ? cg.getUser().getFullName() : "Người chăm sóc";
        String cgPhone = cg != null && cg.getUser() != null && cg.getUser().getPhone() != null
                ? " (SĐT: " + cg.getUser().getPhone() + ")"
                : "";

        String typeLabel = feedbackTypeLabel(normalizedType);
        boolean isIssue = !"SATISFIED".equals(normalizedType);
        String notifTitle = isIssue
                ? "Phản hồi sự cố dịch vụ: " + typeLabel
                : "Phản hồi tích cực từ khách hàng";
        StringBuilder notifContent = new StringBuilder();
        notifContent.append(reporterName)
                .append(" gửi phản hồi [").append(typeLabel).append("] cho dịch vụ \"")
                .append(saved.getCaregiverTaskType().getTaskName())
                .append("\" của ").append(patientName)
                .append(" (Caregiver: ").append(cgName).append(cgPhone).append(").");
        if (cleanMessage != null) {
            notifContent.append(" Nội dung: ").append(cleanMessage);
        }

        List<User> activeStaff = userRepository.findByRoleInOrderByFullNameAsc(List.of(UserRole.STAFF)).stream()
                .filter(u -> u.getStatus() == UserStatus.Active)
                .toList();
        for (User staff : activeStaff) {
            notificationService.send(
                    staff.getUserId(),
                    "CAREGIVER_TASK_FEEDBACK",
                    notifTitle,
                    notifContent.toString(),
                    "CaregiverTask",
                    saved.getId().longValue());
        }

        auditLogService.record(
                actor.userId(),
                "SUBMIT_CAREGIVER_TASK_FEEDBACK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Customer feedback type=" + normalizedType,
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

    /** UC-34 (ST_CongViec): Staff views detail of one caregiver task. */
    @Transactional(readOnly = true)
    public CaregiverTaskDetailResponse getDetailForStaff(Integer taskId) {
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));
        return buildDetailResponse(task);
    }

    /**
     * Scheduled check: detects Assigned tasks overdue by >= 15 minutes without check-in
     * and alerts all Active Staff once per task so they can contact the caregiver and notify the family.
     */
    @Transactional
    public int detectAndAlertLateTasks() {
        LocalDateTime now = LocalDateTime.now().withNano(0);
        List<CaregiverTask> all = caregiverTaskRepository.findAllDetailedOrderByPreferredStartDesc();
        List<User> activeStaff = userRepository.findByRoleInOrderByFullNameAsc(List.of(UserRole.STAFF)).stream()
                .filter(u -> u.getStatus() == UserStatus.Active)
                .toList();
        if (activeStaff.isEmpty()) {
            return 0;
        }
        Map<Integer, User> patientUsers = loadPatientUsers(all);
        int alertedCount = 0;

        for (CaregiverTask task : all) {
            long lateMinutes = computeLateMinutes(task, now);
            if (lateMinutes < LATE_THRESHOLD_MINUTES) {
                continue;
            }
            CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                    task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
            if (meta.lateAlertedAt() != null) {
                continue;
            }

            task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                    meta.serviceIds(),
                    meta.hourlyRateTotal(),
                    meta.estimatedCost(),
                    meta.checkInRequestedAt(),
                    meta.checkOutRequestedAt(),
                    now,
                    meta.lateNotifiedAt(),
                    meta.feedbackType(),
                    meta.feedbackMessage(),
                    meta.feedbackSubmittedAt(),
                    meta.cleanNote()));
            caregiverTaskRepository.save(task);

            String patientName = resolvePatientName(task.getPatient(), patientUsers);
            Caregiver cg = task.getAssignedCaregiver();
            String cgName = cg != null && cg.getUser() != null ? cg.getUser().getFullName() : "Người chăm sóc";
            String cgPhone = cg != null && cg.getUser() != null && cg.getUser().getPhone() != null
                    ? " (SĐT: " + cg.getUser().getPhone() + ")"
                    : "";

            String content = cgName + cgPhone + " chưa check-in dịch vụ \""
                    + task.getCaregiverTaskType().getTaskName() + "\" cho " + patientName
                    + " (hẹn lúc " + task.getPreferredStart().format(HOUR_FMT)
                    + ", trễ " + lateMinutes + " phút). Vui lòng liên hệ người chăm sóc và báo cho gia đình.";

            for (User staff : activeStaff) {
                notificationService.send(
                        staff.getUserId(),
                        "CAREGIVER_LATE_ALERT",
                        "Cảnh báo người chăm sóc đến muộn",
                        content,
                        "CaregiverTask",
                        task.getId().longValue());
            }

            auditLogService.record(
                    activeStaff.get(0).getUserId(),
                    "CAREGIVER_LATE_ALERT",
                    "CaregiverTask",
                    task.getId().longValue(),
                    "Alerted staff: caregiver late by " + lateMinutes + " min",
                    "system");
            alertedCount++;
        }
        return alertedCount;
    }

    /** Staff notifies Elderly and linked Family Members that the assigned Caregiver will arrive late. */
    @Transactional
    public CaregiverTaskDetailResponse notifyFamilyOfLateArrival(
            Integer taskId, NotifyLateArrivalRequest request, CurrentActor actor) {
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));

        if (!STATUS_ASSIGNED.equals(task.getStatus()) || task.getCheckInTime() != null) {
            throw new ApiException(
                    ErrorCode.INVALID_TASK_STATE,
                    "Chỉ có thể gửi thông báo đến muộn cho công việc chưa check-in.");
        }

        LocalDateTime now = LocalDateTime.now().withNano(0);
        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(),
                meta.hourlyRateTotal(),
                meta.estimatedCost(),
                meta.checkInRequestedAt(),
                meta.checkOutRequestedAt(),
                meta.lateAlertedAt() != null ? meta.lateAlertedAt() : now,
                now,
                meta.feedbackType(),
                meta.feedbackMessage(),
                meta.feedbackSubmittedAt(),
                meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        Caregiver cg = saved.getAssignedCaregiver();
        String cgName = cg != null && cg.getUser() != null ? cg.getUser().getFullName() : "Người chăm sóc";
        Integer etaMinutes = request != null ? request.etaMinutes() : null;
        String extraNote = request != null ? trimToNull(request.note()) : null;

        StringBuilder msg = new StringBuilder();
        msg.append("Trung tâm xin thông báo: ").append(cgName)
                .append(" sẽ đến muộn cho dịch vụ \"")
                .append(saved.getCaregiverTaskType().getTaskName())
                .append("\" (hẹn lúc ").append(saved.getPreferredStart().format(HOUR_FMT)).append(").");
        if (etaMinutes != null) {
            msg.append(" Dự kiến đến sau khoảng ").append(etaMinutes).append(" phút.");
        }
        if (extraNote != null) {
            msg.append(" Ghi chú: ").append(extraNote);
        }
        msg.append(" Rất mong gia đình thông cảm.");

        notifyPatientAndFamily(
                saved.getPatient(),
                "CAREGIVER_LATE_NOTICE",
                "Thông báo người chăm sóc đến muộn",
                msg.toString(),
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "STAFF_NOTIFY_LATE_ARRIVAL",
                "CaregiverTask",
                saved.getId().longValue(),
                "Staff notified patient & family of late arrival (eta=" + etaMinutes + ")",
                actor.ipAddress());

        return buildDetailResponse(saved);
    }

    /** Lists Active caregivers who are free during the task's scheduled window (excluding the current caregiver). */
    @Transactional(readOnly = true)
    public List<AvailableCaregiverOption> listAvailableCaregiversForTask(Integer taskId) {
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));

        if (!STATUS_ASSIGNED.equals(task.getStatus()) || task.getCheckInTime() != null) {
            return List.of();
        }

        List<Caregiver> activeCaregivers = caregiverRepository.findAllByUserStatus(UserStatus.Active);
        if (activeCaregivers.isEmpty()) {
            return List.of();
        }

        Integer currentCaregiverId = task.getAssignedCaregiver() != null ? task.getAssignedCaregiver().getId() : null;
        List<Integer> ids = activeCaregivers.stream().map(Caregiver::getId).toList();
        Map<Integer, List<CaregiverTask>> busyByCg = caregiverTaskRepository
                .findByAssignedCaregiverIdInAndStatusIn(ids, BUSY_STATUSES)
                .stream()
                .filter(t -> !Objects.equals(t.getId(), task.getId()))
                .collect(Collectors.groupingBy(t -> t.getAssignedCaregiver().getId()));

        LocalDateTime now = LocalDateTime.now();
        LocalDate taskDate = task.getPreferredStart().toLocalDate();

        return activeCaregivers.stream()
                .filter(cg -> !Objects.equals(cg.getId(), currentCaregiverId))
                .filter(cg -> !isBusy(
                        busyByCg.getOrDefault(cg.getId(), List.of()),
                        task.getPreferredStart(),
                        task.getPreferredEnd(),
                        now))
                .map(cg -> new AvailableCaregiverOption(
                        cg.getId(),
                        cg.getUser() != null ? cg.getUser().getFullName() : "Caregiver #" + cg.getId(),
                        cg.getUser() != null ? cg.getUser().getPhone() : null,
                        countOpenTasksOnDate(busyByCg.getOrDefault(cg.getId(), List.of()), taskDate)))
                .sorted(Comparator.comparingLong(AvailableCaregiverOption::openTasksOnDate)
                        .thenComparing(AvailableCaregiverOption::fullName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /** Staff reassigns an Assigned (not checked-in) task to another free Active caregiver. */
    @Transactional
    public synchronized CaregiverTaskDetailResponse reassignCaregiver(
            Integer taskId, ReassignCaregiverRequest request, CurrentActor actor) {
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));

        if (!STATUS_ASSIGNED.equals(task.getStatus()) || task.getCheckInTime() != null) {
            throw new ApiException(
                    ErrorCode.INVALID_TASK_STATE,
                    "Chỉ có thể đổi người chăm sóc cho công việc đang ở trạng thái Đã phân công và chưa check-in.");
        }

        Caregiver newCaregiver = caregiverRepository.findById(request.caregiverId())
                .filter(cg -> cg.getUser() != null && cg.getUser().getStatus() == UserStatus.Active)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy người chăm sóc đang hoạt động."));

        Caregiver oldCaregiver = task.getAssignedCaregiver();
        if (oldCaregiver != null && Objects.equals(oldCaregiver.getId(), newCaregiver.getId())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Người chăm sóc mới phải khác người hiện tại.");
        }

        List<CaregiverTask> newCgBusyTasks = caregiverTaskRepository
                .findByAssignedCaregiverIdInAndStatusIn(List.of(newCaregiver.getId()), BUSY_STATUSES)
                .stream()
                .filter(t -> !Objects.equals(t.getId(), task.getId()))
                .toList();
        if (isBusy(newCgBusyTasks, task.getPreferredStart(), task.getPreferredEnd(), LocalDateTime.now())) {
            throw new ApiException(
                    ErrorCode.NO_AVAILABLE_CAREGIVER,
                    "Người chăm sóc được chọn đang bận trong khung giờ này.");
        }

        CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
        task.setAssignedCaregiver(newCaregiver);
        // Reset late-arrival flags for the replacement caregiver while preserving customer feedback & clean note
        task.setRequestNote(CareTaskMetadataHelper.encodeTaskRequestNote(
                meta.serviceIds(),
                meta.hourlyRateTotal(),
                meta.estimatedCost(),
                null,
                null,
                null,
                null,
                meta.feedbackType(),
                meta.feedbackMessage(),
                meta.feedbackSubmittedAt(),
                meta.cleanNote()));
        CaregiverTask saved = caregiverTaskRepository.save(task);

        User patientUser = userRepository.findById(saved.getPatient().getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : saved.getPatient().getPatientCode();
        String newCgName = newCaregiver.getUser().getFullName();
        String newCgPhone = newCaregiver.getUser().getPhone() != null
                ? " (SĐT: " + newCaregiver.getUser().getPhone() + ")"
                : "";
        String reason = trimToNull(request.reason());
        String reasonSuffix = reason != null ? " Lý do: " + reason + "." : "";

        // 1. Notify old caregiver
        if (oldCaregiver != null && oldCaregiver.getUser() != null) {
            notificationService.send(
                    oldCaregiver.getUser().getUserId(),
                    "CAREGIVER_TASK_REASSIGNED_OUT",
                    "Công việc chăm sóc đã được điều phối lại",
                    "Công việc \"" + saved.getCaregiverTaskType().getTaskName() + "\" cho " + patientName
                            + " lúc " + saved.getPreferredStart().format(TIME_FMT)
                            + " đã được trung tâm chuyển cho nhân viên khác." + reasonSuffix,
                    "CaregiverTask",
                    saved.getId().longValue());
        }

        // 2. Notify new caregiver
        notificationService.send(
                newCaregiver.getUser().getUserId(),
                "CAREGIVER_TASK_ASSIGNED",
                "Phân công thay thế công việc chăm sóc",
                "Trung tâm vừa điều phối bạn thực hiện dịch vụ \"" + saved.getCaregiverTaskType().getTaskName()
                        + "\" cho " + patientName + " lúc " + saved.getPreferredStart().format(TIME_FMT) + "."
                        + reasonSuffix,
                "CaregiverTask",
                saved.getId().longValue());

        // 3. Notify Elderly & linked Family Members
        notifyPatientAndFamily(
                saved.getPatient(),
                "CAREGIVER_REASSIGNED",
                "Trung tâm đã đổi người chăm sóc",
                "Để đảm bảo đúng lịch hẹn dịch vụ \"" + saved.getCaregiverTaskType().getTaskName()
                        + "\" lúc " + saved.getPreferredStart().format(HOUR_FMT)
                        + ", trung tâm đã điều phối " + newCgName + newCgPhone + " đến thay thế." + reasonSuffix,
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "STAFF_REASSIGN_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Reassigned caregiver from " + (oldCaregiver != null ? oldCaregiver.getId() : "none")
                        + " to " + newCaregiver.getId() + (reason != null ? " reason=" + reason : ""),
                actor.ipAddress());

        return buildDetailResponse(saved);
    }

    /** Staff cancels an Assigned (not checked-in) task due to no-show or operational incident. */
    @Transactional
    public CaregiverTaskDetailResponse cancelTaskByStaff(
            Integer taskId, StaffCancelCareTaskRequest request, CurrentActor actor) {
        CaregiverTask task = caregiverTaskRepository.findDetailedById(taskId)
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_NOT_FOUND));

        if (!STATUS_ASSIGNED.equals(task.getStatus()) || task.getCheckInTime() != null) {
            throw new ApiException(
                    ErrorCode.TASK_CANNOT_CANCEL,
                    "Chỉ có thể hủy công việc đang ở trạng thái Đã phân công và chưa check-in.");
        }

        String reason = trimToNull(request != null ? request.reason() : null);
        if (reason == null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Vui lòng nhập lý do hủy ca.");
        }

        task.setStatus(STATUS_CANCELLED);
        CaregiverTask saved = caregiverTaskRepository.save(task);

        User patientUser = userRepository.findById(saved.getPatient().getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : saved.getPatient().getPatientCode();

        if (saved.getAssignedCaregiver() != null && saved.getAssignedCaregiver().getUser() != null) {
            notificationService.send(
                    saved.getAssignedCaregiver().getUser().getUserId(),
                    "CAREGIVER_TASK_CANCELLED",
                    "Công việc chăm sóc đã bị trung tâm hủy",
                    "Công việc \"" + saved.getCaregiverTaskType().getTaskName() + "\" cho " + patientName
                            + " lúc " + saved.getPreferredStart().format(TIME_FMT)
                            + " đã bị hủy bởi bộ phận điều phối. Lý do: " + reason + ".",
                    "CaregiverTask",
                    saved.getId().longValue());
        }

        notifyPatientAndFamily(
                saved.getPatient(),
                "CAREGIVER_TASK_CANCELLED_BY_STAFF",
                "Thông báo hủy ca chăm sóc do sự cố",
                "Trung tâm rất xin lỗi phải hủy dịch vụ \"" + saved.getCaregiverTaskType().getTaskName()
                        + "\" (hẹn lúc " + saved.getPreferredStart().format(TIME_FMT)
                        + "). Lý do: " + reason + ". Gia đình có thể đặt lại khung giờ khác trong mục Dịch vụ.",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "STAFF_CANCEL_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Staff cancelled caregiver task: " + reason,
                actor.ipAddress());

        return buildDetailResponse(saved);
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
        long lateMinutes = computeLateMinutes(task, LocalDateTime.now());
        boolean isLate = lateMinutes >= LATE_THRESHOLD_MINUTES;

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
                cg != null && cg.getUser() != null ? cg.getUser().getPhone() : null,
                task.getPreferredStart(),
                task.getPreferredEnd(),
                meta.cleanNote(),
                task.getStatus(),
                meta.checkInRequestedAt(),
                task.getCheckInTime(),
                meta.checkOutRequestedAt(),
                task.getCheckOutTime(),
                isLate,
                isLate ? lateMinutes : 0L,
                meta.lateNotifiedAt(),
                meta.feedbackType(),
                meta.feedbackMessage(),
                meta.feedbackSubmittedAt(),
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
        long lateMinutes = computeLateMinutes(task, LocalDateTime.now());
        boolean isLate = lateMinutes >= LATE_THRESHOLD_MINUTES;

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
                cg != null && cg.getUser() != null ? cg.getUser().getPhone() : null,
                task.getPreferredStart(),
                task.getPreferredEnd(),
                meta.cleanNote(),
                task.getStatus(),
                meta.checkInRequestedAt(),
                task.getCheckInTime(),
                meta.checkOutRequestedAt(),
                task.getCheckOutTime(),
                isLate,
                isLate ? lateMinutes : 0L,
                meta.lateNotifiedAt(),
                meta.feedbackType(),
                meta.feedbackMessage(),
                meta.feedbackSubmittedAt(),
                task.getTaskResult(),
                task.getObservations(),
                task.getOptionalMeasurements());
    }

    private static String normalizeFeedbackType(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Vui lòng chọn loại phản hồi.");
        }
        return switch (raw.trim().toUpperCase(Locale.ROOT)) {
            case "NOT_ARRIVED" -> "NOT_ARRIVED";
            case "LATE" -> "LATE";
            case "QUALITY_ISSUE" -> "QUALITY_ISSUE";
            case "SATISFIED" -> "SATISFIED";
            case "OTHER" -> "OTHER";
            default -> throw new ApiException(ErrorCode.VALIDATION_ERROR, "Loại phản hồi không hợp lệ.");
        };
    }

    private static String feedbackTypeLabel(String type) {
        return switch (type) {
            case "NOT_ARRIVED" -> "Người chăm sóc chưa đến";
            case "LATE" -> "Đến muộn";
            case "QUALITY_ISSUE" -> "Chất lượng chưa hài lòng";
            case "SATISFIED" -> "Hài lòng";
            default -> "Phản hồi khác";
        };
    }

    private static long computeLateMinutes(CaregiverTask task, LocalDateTime now) {
        if (!STATUS_ASSIGNED.equals(task.getStatus())
                || task.getCheckInTime() != null
                || task.getPreferredStart() == null) {
            return 0L;
        }
        if (!now.isAfter(task.getPreferredStart())) {
            return 0L;
        }
        return Duration.between(task.getPreferredStart(), now).toMinutes();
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
