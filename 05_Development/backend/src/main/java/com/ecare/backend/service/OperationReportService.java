package com.ecare.backend.service;

import com.ecare.backend.dto.report.OperationReportResponse;
import com.ecare.backend.dto.report.OperationReportResponse.DoctorAppointmentStats;
import com.ecare.backend.dto.report.OperationReportResponse.TaskTypeCount;
import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.CaregiverTask;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.CaregiverTaskRepository;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import com.ecare.backend.repository.NursingCareOrderRepository;
import com.ecare.backend.repository.PatientRepository;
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

/** Staff operation report aggregation (UC-49, ST_BaoCao). */
@Service
@RequiredArgsConstructor
public class OperationReportService {

    private final PatientRepository patientRepository;
    private final CaregiverTaskRepository caregiverTaskRepository;
    private final CaregiverTaskTypeRepository caregiverTaskTypeRepository;
    private final NursingCareOrderRepository nursingCareOrderRepository;
    private final AlertRepository alertRepository;
    private final AppointmentRepository appointmentRepository;

    @Transactional(readOnly = true)
    public OperationReportResponse getReport(LocalDate from, LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.now();
        LocalDate start = from != null ? from : end.minusDays(29);
        if (start.isAfter(end)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "from date must be before or equal to to date");
        }

        LocalDateTime fromDateTime = start.atStartOfDay();
        LocalDateTime toDateTime = end.atTime(LocalTime.MAX);

        List<Patient> allPatients = patientRepository.findAll();
        long totalPatients = allPatients.size();
        long activePatients = allPatients.stream()
                .filter(p -> "Active".equalsIgnoreCase(p.getStatus()))
                .count();

        List<CaregiverTask> tasks = caregiverTaskRepository.findByPreferredStartBetween(fromDateTime, toDateTime);
        long caregiverTasksTotal = tasks.size();
        long nonCancelledTasks = tasks.stream()
                .filter(t -> !"Cancelled".equalsIgnoreCase(t.getStatus()))
                .count();
        long completedTasks = tasks.stream()
                .filter(t -> "Completed".equalsIgnoreCase(t.getStatus()))
                .count();
        Double completionRate = nonCancelledTasks == 0
                ? null
                : Math.round((completedTasks * 1000.0) / nonCancelledTasks) / 10.0;

        long nursingCareOrdersTotal = nursingCareOrderRepository.countByScheduledStartBetween(fromDateTime, toDateTime);

        List<Alert> alerts = alertRepository.findByTriggeredAtBetween(fromDateTime, toDateTime);
        long alertsTotal = alerts.size();
        long unresolvedAlerts = alerts.stream()
                .filter(a -> !"Resolved".equalsIgnoreCase(a.getState()))
                .count();

        // Caregiver tasks by type (count every selected service in multi-service bookings)
        Map<Integer, Long> countByTypeId = new LinkedHashMap<>();
        for (CaregiverTask task : tasks) {
            CareTaskMetadataHelper.ParsedTaskMeta meta = CareTaskMetadataHelper.parseTaskRequestNote(
                    task.getRequestNote(), task.getCaregiverTaskType(), task.getPreferredStart(), task.getPreferredEnd());
            for (Integer serviceId : meta.serviceIds()) {
                countByTypeId.merge(serviceId, 1L, Long::sum);
            }
        }
        List<CaregiverTaskType> allTypes = caregiverTaskTypeRepository.findAllByOrderByIdAsc();
        List<TaskTypeCount> tasksByType = allTypes.stream()
                .filter(type -> Boolean.TRUE.equals(type.getIsActive()) || countByTypeId.containsKey(type.getId()))
                .map(type -> new TaskTypeCount(
                        type.getId(),
                        type.getTaskName(),
                        countByTypeId.getOrDefault(type.getId(), 0L)))
                .sorted(Comparator.comparingLong(TaskTypeCount::count).reversed()
                        .thenComparing(TaskTypeCount::taskName))
                .toList();

        // Appointments by doctor in period
        List<Appointment> appointments = appointmentRepository
                .findByScheduledStartBetweenWithDoctor(fromDateTime, toDateTime);
        Map<Integer, List<Appointment>> apptsByDoc = appointments.stream()
                .collect(Collectors.groupingBy(
                        a -> a.getDoctor().getDoctorId(),
                        LinkedHashMap::new,
                        Collectors.toList()));

        List<DoctorAppointmentStats> appointmentsByDoctor = apptsByDoc.entrySet().stream()
                .map(entry -> {
                    List<Appointment> docAppts = entry.getValue();
                    String doctorName = docAppts.get(0).getDoctor().getUser().getFullName();
                    long total = docAppts.size();
                    long completed = docAppts.stream()
                            .filter(a -> "Completed".equalsIgnoreCase(a.getStatus()))
                            .count();
                    long cancelled = docAppts.stream()
                            .filter(a -> "Cancelled".equalsIgnoreCase(a.getStatus()))
                            .count();
                    return new DoctorAppointmentStats(entry.getKey(), doctorName, total, completed, cancelled);
                })
                .sorted(Comparator.comparingLong(DoctorAppointmentStats::total).reversed()
                        .thenComparing(DoctorAppointmentStats::doctorName))
                .toList();

        return new OperationReportResponse(
                start,
                end,
                activePatients,
                totalPatients,
                caregiverTasksTotal,
                nursingCareOrdersTotal,
                alertsTotal,
                unresolvedAlerts,
                completionRate,
                tasksByType,
                appointmentsByDoctor);
    }
}
