package com.ecare.backend.service;

import com.ecare.backend.dto.schedule.DoctorOptionResponse;
import com.ecare.backend.dto.schedule.SaveWeekScheduleRequest;
import com.ecare.backend.dto.schedule.ShiftRequest;
import com.ecare.backend.dto.schedule.ShiftResponse;
import com.ecare.backend.dto.schedule.WeekScheduleResponse;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.entity.WorkSchedule;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.WorkScheduleRepository;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-23 Manage Doctor Working Schedule. Staff enter the doctor's shifts week by week;
 * the doctor only views them ("My Working Schedule"). Nurses and caregivers have no working schedule.
 * A shift that already has appointments (Booked or Completed) cannot be removed: cancel or move them first.
 * Days before today are history: their shifts can no longer be added or removed (a past week is read-only).
 */
@Service
@RequiredArgsConstructor
public class WorkScheduleService {

    static final String ACTIVE = "Active";
    static final String CANCELLED = "Cancelled";

    private final WorkScheduleRepository workScheduleRepository;
    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final AppointmentRepository appointmentRepository;

    /** Active doctors for the drop-down list of the Staff screen. */
    @Transactional(readOnly = true)
    public List<DoctorOptionResponse> listDoctors() {
        return doctorRepository.findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus.Active).stream()
                .map(DoctorOptionResponse::from)
                .toList();
    }

    /** The shifts of one doctor in the week that contains {@code anyDayOfWeek}. */
    @Transactional(readOnly = true)
    public WeekScheduleResponse getWeek(Integer doctorUserId, LocalDate anyDayOfWeek) {
        requireDoctor(doctorUserId);
        LocalDate weekStart = weekStart(anyDayOfWeek);
        LocalDate weekEnd = weekStart.plusDays(6);
        List<Appointment> appointments = appointmentsOfWeek(doctorUserId, weekStart);
        List<ShiftResponse> shifts = workScheduleRepository
                .findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                        doctorUserId, ACTIVE, weekStart, weekEnd)
                .stream()
                .map(schedule -> ShiftResponse.from(schedule, countAppointments(schedule, appointments)))
                .toList();
        return new WeekScheduleResponse(doctorUserId, weekStart, weekEnd, shifts);
    }

    /**
     * Saves the week as Staff entered it. Shifts that are no longer wanted are set to Cancelled (not deleted);
     * a cancelled shift that is wanted again becomes Active again; new shifts are created.
     */
    @Transactional
    public WeekScheduleResponse saveWeek(Integer doctorUserId, LocalDate anyDayOfWeek,
                                         SaveWeekScheduleRequest request, Integer staffUserId) {
        requireDoctor(doctorUserId);
        LocalDate weekStart = weekStart(anyDayOfWeek);
        LocalDate weekEnd = weekStart.plusDays(6);

        Set<String> wanted = new HashSet<>();
        for (ShiftRequest shift : request.shifts()) {
            if (shift.workDate().isBefore(weekStart) || shift.workDate().isAfter(weekEnd)) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR);
            }
            wanted.add(key(shift.workDate(), shift.shiftType().name()));
        }

        List<WorkSchedule> existing = new ArrayList<>(workScheduleRepository
                .findAllByUser_UserIdAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(doctorUserId, weekStart, weekEnd));
        Map<String, WorkSchedule> byKey = new HashMap<>();
        for (WorkSchedule schedule : existing) {
            String key = key(schedule.getWorkDate(), schedule.getShiftType());
            // If the same shift is stored twice, keep one row (an Active one if any) and cancel the other.
            WorkSchedule previous = byKey.get(key);
            if (previous == null || (!ACTIVE.equals(previous.getStatus()) && ACTIVE.equals(schedule.getStatus()))) {
                byKey.put(key, schedule);
                if (previous != null) previous.setStatus(CANCELLED);
            } else {
                schedule.setStatus(CANCELLED);
            }
        }

        // Days before today keep their shifts as they are: nothing may be added or removed there.
        LocalDate today = LocalDate.now(AppointmentService.CLINIC_ZONE);
        Set<String> activeNow = new HashSet<>();
        for (Map.Entry<String, WorkSchedule> entry : byKey.entrySet()) {
            if (ACTIVE.equals(entry.getValue().getStatus())) activeNow.add(entry.getKey());
        }
        Set<String> changed = new HashSet<>(activeNow);
        changed.addAll(wanted);
        changed.removeIf(k -> activeNow.contains(k) && wanted.contains(k));
        for (String k : changed) {
            if (LocalDate.parse(k.substring(0, k.indexOf('|'))).isBefore(today)) {
                throw new ApiException(ErrorCode.SHIFT_IN_PAST);
            }
        }

        // A shift that is worked now and would become a day off must have no appointments.
        List<Appointment> appointments = appointmentsOfWeek(doctorUserId, weekStart);
        for (Map.Entry<String, WorkSchedule> entry : byKey.entrySet()) {
            WorkSchedule schedule = entry.getValue();
            boolean removed = ACTIVE.equals(schedule.getStatus()) && !wanted.contains(entry.getKey());
            if (removed && countAppointments(schedule, appointments) > 0) {
                throw new ApiException(ErrorCode.SHIFT_HAS_APPOINTMENTS);
            }
        }

        User staff = userRepository.getReferenceById(staffUserId);
        for (Map.Entry<String, WorkSchedule> entry : byKey.entrySet()) {
            WorkSchedule schedule = entry.getValue();
            boolean keep = wanted.remove(entry.getKey());
            String status = keep ? ACTIVE : CANCELLED;
            if (!status.equals(schedule.getStatus())) {
                schedule.setStatus(status);
                schedule.setCreatedBy(staff);
            }
        }

        User doctor = userRepository.getReferenceById(doctorUserId);
        for (ShiftRequest shift : request.shifts()) {
            if (!wanted.remove(key(shift.workDate(), shift.shiftType().name()))) continue; // already handled
            WorkSchedule schedule = new WorkSchedule();
            schedule.setUser(doctor);
            schedule.setWorkDate(shift.workDate());
            schedule.setShiftType(shift.shiftType().name());
            schedule.setStartTime(shift.shiftType().getStartTime());
            schedule.setEndTime(shift.shiftType().getEndTime());
            schedule.setStatus(ACTIVE);
            schedule.setCreatedBy(staff);
            existing.add(schedule);
        }
        workScheduleRepository.saveAll(existing);

        List<ShiftResponse> shifts = existing.stream()
                .filter(schedule -> ACTIVE.equals(schedule.getStatus()))
                .sorted((a, b) -> {
                    int byDate = a.getWorkDate().compareTo(b.getWorkDate());
                    return byDate != 0 ? byDate : a.getStartTime().compareTo(b.getStartTime());
                })
                .map(schedule -> ShiftResponse.from(schedule, countAppointments(schedule, appointments)))
                .toList();
        return new WeekScheduleResponse(doctorUserId, weekStart, weekEnd, shifts);
    }

    /** Appointments of the doctor in the week (Monday 00:00 to next Monday 00:00), cancelled ones left out. */
    private List<Appointment> appointmentsOfWeek(Integer doctorUserId, LocalDate weekStart) {
        return appointmentRepository.findNotCancelledOverlapping(doctorUserId,
                weekStart.atStartOfDay(), weekStart.plusDays(7).atStartOfDay());
    }

    /** Appointments that overlap the hours of the shift. */
    private static int countAppointments(WorkSchedule schedule, List<Appointment> appointments) {
        LocalDateTime start = schedule.getWorkDate().atTime(schedule.getStartTime());
        LocalDateTime end = schedule.getWorkDate().atTime(schedule.getEndTime());
        return (int) appointments.stream()
                .filter(a -> a.getScheduledStart().isBefore(end) && a.getScheduledEnd().isAfter(start))
                .count();
    }

    private void requireDoctor(Integer doctorUserId) {
        if (!doctorRepository.existsByUser_UserId(doctorUserId)) {
            throw new ApiException(ErrorCode.DOCTOR_NOT_FOUND);
        }
    }

    /** Monday of the week; today's week when no date is given. */
    static LocalDate weekStart(LocalDate anyDay) {
        LocalDate day = anyDay != null ? anyDay : LocalDate.now();
        return day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    private static String key(LocalDate date, String shiftType) {
        return date + "|" + shiftType;
    }
}
