package com.ecare.backend.service;

import com.ecare.backend.dto.report.OperationReportResponse;
import com.ecare.backend.dto.report.OperationReportResponse.CaregiverStats;
import com.ecare.backend.dto.report.OperationReportResponse.TaskTypeCount;
import com.ecare.backend.entity.CaregiverTask;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverTaskRepository;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Staff service report (UC-49, ST_BaoCao): caregiver services in a period. */
@Service
@RequiredArgsConstructor
public class OperationReportService {

    private final CaregiverTaskRepository caregiverTaskRepository;
    private final CaregiverTaskTypeRepository caregiverTaskTypeRepository;

    /** Without dates the report covers the last 30 days up to today. */
    @Transactional(readOnly = true)
    public OperationReportResponse getReport(LocalDate from, LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.now();
        LocalDate start = from != null ? from : end.minusDays(29);
        if (start.isAfter(end)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "from date must be before or equal to to date");
        }

        LocalDateTime fromDateTime = start.atStartOfDay();
        LocalDateTime toDateTime = end.atTime(LocalTime.MAX);
        List<CaregiverTask> tasks = caregiverTaskRepository.findByPreferredStartBetween(fromDateTime, toDateTime);

        long completed = tasks.stream().filter(t -> isStatus(t, "Completed")).count();
        long cancelled = tasks.stream().filter(t -> isStatus(t, "Cancelled")).count();
        long notCancelled = tasks.size() - cancelled;
        Double completionRate = notCancelled == 0
                ? null
                : Math.round((completed * 1000.0) / notCancelled) / 10.0;

        return new OperationReportResponse(
                start,
                end,
                tasks.size(),
                completed,
                cancelled,
                tasks.size() - completed - cancelled,
                completionRate,
                countByType(tasks),
                countByCaregiver(tasks));
    }

    private static boolean isStatus(CaregiverTask task, String status) {
        return status.equalsIgnoreCase(task.getStatus());
    }

    /** Every selected service counts, because one booking can have several services. */
    private List<TaskTypeCount> countByType(List<CaregiverTask> tasks) {
        Map<Integer, Long> countByTypeId = new LinkedHashMap<>();
        for (CaregiverTask task : tasks) {
            CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                    task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
            for (Integer serviceId : meta.serviceIds()) {
                countByTypeId.merge(serviceId, 1L, Long::sum);
            }
        }
        List<CaregiverTaskType> allTypes = caregiverTaskTypeRepository.findAllByOrderByIdAsc();
        return allTypes.stream()
                .filter(type -> Boolean.TRUE.equals(type.getIsActive()) || countByTypeId.containsKey(type.getId()))
                .map(type -> new TaskTypeCount(type.getId(), type.getTaskName(), countByTypeId.getOrDefault(type.getId(), 0L)))
                .sorted(Comparator.comparingLong(TaskTypeCount::count).reversed()
                        .thenComparing(TaskTypeCount::taskName))
                .toList();
    }

    /** Services that already have a caregiver, grouped by caregiver. */
    private List<CaregiverStats> countByCaregiver(List<CaregiverTask> tasks) {
        Map<Integer, List<CaregiverTask>> byCaregiver = tasks.stream()
                .filter(t -> t.getAssignedCaregiver() != null && !isStatus(t, "Cancelled"))
                .collect(Collectors.groupingBy(t -> t.getAssignedCaregiver().getId(), LinkedHashMap::new, Collectors.toList()));
        return byCaregiver.entrySet().stream()
                .map(entry -> {
                    List<CaregiverTask> list = entry.getValue();
                    String name = list.get(0).getAssignedCaregiver().getUser().getFullName();
                    long done = list.stream().filter(t -> isStatus(t, "Completed")).count();
                    return new CaregiverStats(entry.getKey(), name, list.size(), done);
                })
                .sorted(Comparator.comparingLong(CaregiverStats::total).reversed()
                        .thenComparing(CaregiverStats::caregiverName))
                .toList();
    }
}
