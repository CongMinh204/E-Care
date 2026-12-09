package com.ecare.backend.dto.report;

import java.time.LocalDate;
import java.util.List;

public record OperationReportResponse(
        LocalDate fromDate,
        LocalDate toDate,
        long activePatients,
        long totalPatients,
        long caregiverTasksTotal,
        long nursingCareOrdersTotal,
        long alertsTotal,
        long unresolvedAlerts,
        Double taskCompletionRate,
        List<TaskTypeCount> tasksByType,
        List<DoctorAppointmentStats> appointmentsByDoctor) {

    public record TaskTypeCount(
            Integer taskTypeId,
            String taskName,
            long count) {
    }

    public record DoctorAppointmentStats(
            Integer doctorId,
            String doctorName,
            long total,
            long completed,
            long cancelled) {
    }
}
