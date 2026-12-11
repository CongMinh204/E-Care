package com.ecare.backend.service;

import com.ecare.backend.dto.schedule.SaveWeekScheduleRequest;
import com.ecare.backend.dto.schedule.ShiftRequest;
import com.ecare.backend.entity.ShiftType;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.WorkSchedule;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.WorkScheduleRepository;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class WorkScheduleServiceTest {

    private static final int DOCTOR_USER_ID = 3;
    private static final int STAFF_USER_ID = 2;

    @Mock private WorkScheduleRepository workScheduleRepository;
    @Mock private DoctorRepository doctorRepository;
    @Mock private UserRepository userRepository;
    @Mock private AppointmentRepository appointmentRepository;

    private WorkScheduleService service;
    private final LocalDate today = LocalDate.now(AppointmentService.CLINIC_ZONE);
    private final List<WorkSchedule> stored = new ArrayList<>();

    @BeforeEach
    void setUp() {
        service = new WorkScheduleService(workScheduleRepository, doctorRepository, userRepository,
                appointmentRepository);
        when(doctorRepository.existsByUser_UserId(DOCTOR_USER_ID)).thenReturn(true);
        when(workScheduleRepository.findAllByUser_UserIdAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                eq(DOCTOR_USER_ID), any(), any())).thenReturn(stored);
        when(appointmentRepository.findNotCancelledOverlapping(anyInt(), any(), any())).thenReturn(List.of());
        when(userRepository.getReferenceById(anyInt())).thenAnswer(inv -> new User());
    }

    private WorkSchedule shift(LocalDate day, ShiftType type) {
        WorkSchedule schedule = new WorkSchedule();
        schedule.setWorkDate(day);
        schedule.setShiftType(type.name());
        schedule.setStartTime(type.getStartTime());
        schedule.setEndTime(type.getEndTime());
        schedule.setStatus("Active");
        return schedule;
    }

    private SaveWeekScheduleRequest request(ShiftRequest... shifts) {
        return new SaveWeekScheduleRequest(List.of(shifts));
    }

    @Test
    void addingAShiftToAPastWeekIsRefused() {
        LocalDate lastWeek = today.minusDays(7);

        assertThatThrownBy(() -> service.saveWeek(DOCTOR_USER_ID, lastWeek,
                request(new ShiftRequest(lastWeek, ShiftType.Morning)), STAFF_USER_ID))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.SHIFT_IN_PAST);
        verify(workScheduleRepository, never()).saveAll(any());
    }

    @Test
    void removingAShiftOfAPastDayIsRefused() {
        LocalDate lastWeek = today.minusDays(7);
        stored.add(shift(lastWeek, ShiftType.Afternoon));

        assertThatThrownBy(() -> service.saveWeek(DOCTOR_USER_ID, lastWeek, request(), STAFF_USER_ID))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.SHIFT_IN_PAST);
        assertThat(stored.get(0).getStatus()).isEqualTo("Active");
    }

    @Test
    void savingAPastDayUnchangedIsAllowedWhileTodayAndLaterChange() {
        // A past day of this week keeps its shift; a new shift is added today.
        LocalDate past = today.minusDays(7);
        stored.add(shift(past, ShiftType.Morning));

        service.saveWeek(DOCTOR_USER_ID, past,
                request(new ShiftRequest(past, ShiftType.Morning)), STAFF_USER_ID);
        verify(workScheduleRepository).saveAll(any());

        stored.clear();
        var week = service.saveWeek(DOCTOR_USER_ID, today,
                request(new ShiftRequest(today, ShiftType.Afternoon)), STAFF_USER_ID);
        assertThat(week.shifts()).anyMatch(s -> s.workDate().equals(today));
    }
}
