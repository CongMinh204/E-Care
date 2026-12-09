package com.ecare.backend.service;

import com.ecare.backend.dto.caretask.CareTaskResponse;
import com.ecare.backend.dto.caretask.CreateCareTaskRequest;
import com.ecare.backend.dto.caretask.NextAvailableResponse;
import com.ecare.backend.entity.Caregiver;
import com.ecare.backend.entity.CaregiverTask;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverRepository;
import com.ecare.backend.repository.CaregiverTaskRepository;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Caregiver task booking and auto-assignment (UC-28, UC-29, UC-34). */
@Service
@RequiredArgsConstructor
public class CaregiverTaskService {

    public static final String STATUS_ASSIGNED = "Assigned";
    public static final String STATUS_IN_PROGRESS = "In Progress";
    public static final String STATUS_COMPLETED = "Completed";
    public static final String STATUS_CANCELLED = "Cancelled";

    private static final List<String> BUSY_STATUSES = List.of(STATUS_ASSIGNED, STATUS_IN_PROGRESS);
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final CaregiverTaskRepository caregiverTaskRepository;
    private final CaregiverTaskTypeRepository caregiverTaskTypeRepository;
    private final CaregiverRepository caregiverRepository;
    private final PatientRepository patientRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    @Transactional
    public synchronized CareTaskResponse createTask(CreateCareTaskRequest request, CurrentActor actor) {
        ensureElderlyOrFamily(actor);

        Patient patient = resolveTargetPatient(request.patientId(), actor);
        CaregiverTaskType taskType = caregiverTaskTypeRepository.findById(request.caregiverTaskTypeId())
                .filter(t -> Boolean.TRUE.equals(t.getIsActive()))
                .orElseThrow(() -> new ApiException(ErrorCode.CAREGIVER_TASK_TYPE_NOT_FOUND, "Selected service is not active"));

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime reqStart = request.preferredStart();
        if (reqStart == null || reqStart.isBefore(now.minusMinutes(1))) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Start time must be in the present or future");
        }

        // Each service type has a fixed duration; compute end time from estimated_duration_min.
        LocalDateTime reqEnd = request.preferredEnd() != null
                ? request.preferredEnd()
                : reqStart.plusMinutes(taskType.getEstimatedDurationMin());
        if (!reqEnd.isAfter(reqStart)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "End time must be after start time");
        }

        Caregiver assigned = autoAssignCaregiver(reqStart, reqEnd, now);
        User requester = userRepository.findById(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));

        CaregiverTask task = new CaregiverTask();
        task.setPatient(patient);
        task.setCaregiverTaskType(taskType);
        task.setRequestedBy(requester);
        task.setAssignedCaregiver(assigned);
        task.setPreferredStart(reqStart);
        task.setPreferredEnd(reqEnd);
        task.setRequestNote(trimToNull(request.requestNote()));
        task.setStatus(STATUS_ASSIGNED);
        CaregiverTask saved = caregiverTaskRepository.save(task);

        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();

        notificationService.send(
                assigned.getUser().getUserId(),
                "CAREGIVER_TASK_ASSIGNED",
                "Công việc chăm sóc mới",
                "Bạn được phân công dịch vụ \"" + taskType.getTaskName() + "\" cho " + patientName
                        + " lúc " + reqStart.format(TIME_FMT) + ".",
                "CaregiverTask",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "CREATE_CAREGIVER_TASK",
                "CaregiverTask",
                saved.getId().longValue(),
                "Created task type=" + taskType.getTaskName() + ", caregiverId=" + assigned.getId(),
                actor.ipAddress());

        return toResponse(saved, patientName);
    }

    @Transactional(readOnly = true)
    public List<CareTaskResponse> listForElderlyOrFamily(Integer patientId, CurrentActor actor) {
        ensureElderlyOrFamily(actor);
        Patient patient = resolveTargetPatient(patientId, actor);
        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();

        return caregiverTaskRepository.findByPatientIdOrderByPreferredStartDesc(patient.getPatientId()).stream()
                .map(task -> toResponse(task, patientName))
                .toList();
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

    private static CareTaskResponse toResponse(CaregiverTask task, String patientName) {
        Caregiver cg = task.getAssignedCaregiver();
        return new CareTaskResponse(
                task.getId(),
                task.getPatient().getPatientId(),
                patientName,
                task.getPatient().getPatientCode(),
                task.getCaregiverTaskType().getId(),
                task.getCaregiverTaskType().getTaskName(),
                task.getCaregiverTaskType().getEstimatedDurationMin(),
                task.getRequestedBy().getUserId(),
                cg != null ? cg.getId() : null,
                cg != null && cg.getUser() != null ? cg.getUser().getFullName() : null,
                task.getPreferredStart(),
                task.getPreferredEnd(),
                task.getRequestNote(),
                task.getStatus(),
                task.getCheckInTime(),
                task.getCheckOutTime(),
                task.getTaskResult(),
                task.getObservations(),
                task.getOptionalMeasurements());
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
