package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.report.OperationReportResponse;
import com.ecare.backend.entity.Caregiver;
import com.ecare.backend.entity.CaregiverTask;
import com.ecare.backend.entity.CaregiverTaskType;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CaregiverTaskRepository;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OperationReportServiceTest {

    private CaregiverTaskRepository taskRepository;
    private CaregiverTaskTypeRepository typeRepository;
    private OperationReportService service;
    private CaregiverTaskType bathing;
    private CaregiverTaskType meals;

    @BeforeEach
    void setUp() {
        taskRepository = mock(CaregiverTaskRepository.class);
        typeRepository = mock(CaregiverTaskTypeRepository.class);
        service = new OperationReportService(taskRepository, typeRepository);
        bathing = type(1, "Bathing");
        meals = type(2, "Meals");
        when(typeRepository.findAllByOrderByIdAsc()).thenReturn(List.of(bathing, meals));
    }

    private CaregiverTaskType type(int id, String name) {
        CaregiverTaskType type = new CaregiverTaskType();
        type.setId(id);
        type.setTaskName(name);
        type.setIsActive(true);
        return type;
    }

    private Caregiver caregiver(int id, String name) {
        User user = new User();
        user.setFullName(name);
        Caregiver caregiver = new Caregiver();
        caregiver.setId(id);
        caregiver.setUser(user);
        return caregiver;
    }

    private CaregiverTask task(CaregiverTaskType type, String status, Caregiver caregiver) {
        CaregiverTask task = new CaregiverTask();
        task.setCaregiverTaskType(type);
        task.setStatus(status);
        task.setAssignedCaregiver(caregiver);
        task.setPreferredStart(LocalDateTime.of(2026, 12, 10, 8, 0));
        task.setPreferredEnd(LocalDateTime.of(2026, 12, 10, 9, 0));
        return task;
    }

    private void givenTasks(CaregiverTask... tasks) {
        when(taskRepository.findByPreferredStartBetween(any(), any())).thenReturn(List.of(tasks));
    }

    @Test
    void countsServicesByStatusAndCompletionRate() {
        Caregiver ha = caregiver(5, "Ha");
        givenTasks(
                task(bathing, "Completed", ha),
                task(bathing, "Completed", ha),
                task(meals, "In Progress", ha),
                task(meals, "Requested", null),
                task(meals, "Cancelled", null));

        OperationReportResponse report = service.getReport(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31));

        assertThat(report.totalTasks()).isEqualTo(5);
        assertThat(report.completedTasks()).isEqualTo(2);
        assertThat(report.cancelledTasks()).isEqualTo(1);
        assertThat(report.activeTasks()).isEqualTo(2);
        assertThat(report.completionRate()).isEqualTo(50.0); // 2 of the 4 that were not cancelled
    }

    @Test
    void countsServicesByTypeMostFirst() {
        givenTasks(task(bathing, "Completed", null), task(meals, "Requested", null), task(meals, "Requested", null));

        OperationReportResponse report = service.getReport(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31));

        assertThat(report.tasksByType()).extracting(t -> t.taskName() + ":" + t.count())
                .containsExactly("Meals:2", "Bathing:1");
    }

    @Test
    void groupsByCaregiverAndSkipsCancelledAndUnassigned() {
        Caregiver ha = caregiver(5, "Ha");
        Caregiver an = caregiver(6, "An");
        givenTasks(
                task(bathing, "Completed", ha),
                task(bathing, "Assigned", ha),
                task(meals, "Completed", an),
                task(meals, "Cancelled", an),
                task(meals, "Requested", null));

        OperationReportResponse report = service.getReport(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31));

        assertThat(report.tasksByCaregiver()).extracting(c -> c.caregiverName() + ":" + c.total() + ":" + c.completed())
                .containsExactly("Ha:2:1", "An:1:1");
    }

    @Test
    void emptyPeriodHasNoRate() {
        givenTasks();

        OperationReportResponse report = service.getReport(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31));

        assertThat(report.totalTasks()).isZero();
        assertThat(report.completionRate()).isNull();
        assertThat(report.tasksByCaregiver()).isEmpty();
    }

    @Test
    void refusesStartAfterEnd() {
        ApiException ex = org.junit.jupiter.api.Assertions.assertThrows(ApiException.class,
                () -> service.getReport(LocalDate.of(2026, 12, 31), LocalDate.of(2026, 12, 1)));
        assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.VALIDATION_ERROR);
    }
}
