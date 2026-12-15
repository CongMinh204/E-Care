package com.ecare.backend.dto.report;

import java.time.LocalDate;
import java.util.List;

/**
 * Staff service report (UC-49, ST_BaoCao): caregiver services booked in a period, by status, by type and by
 * caregiver. {@code completionRate} is the percentage of completed services among the services that were not
 * cancelled (null when there are none).
 */
public record OperationReportResponse(
        LocalDate fromDate,
        LocalDate toDate,
        long totalTasks,
        long completedTasks,
        long cancelledTasks,
        long activeTasks,
        Double completionRate,
        List<TaskTypeCount> tasksByType,
        List<CaregiverStats> tasksByCaregiver) {

    public record TaskTypeCount(
            Integer taskTypeId,
            String taskName,
            long count) {
    }

    /** Services assigned to one caregiver in the period. */
    public record CaregiverStats(
            Integer caregiverId,
            String caregiverName,
            long total,
            long completed) {
    }
}
