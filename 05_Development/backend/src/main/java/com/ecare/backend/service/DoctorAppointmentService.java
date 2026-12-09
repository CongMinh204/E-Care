package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.dto.appointment.DoctorAppointmentDetailResponse;
import com.ecare.backend.dto.appointment.DoctorAppointmentListResponse;
import com.ecare.backend.dto.appointment.RecordResultRequest;
import com.ecare.backend.dto.appointment.SaveCareNoteRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The doctor's own medical appointments: "My appointments" (DR_LichKham), UC-26 Record Appointment Result
 * (DR_KetQuaKham) and the care note after the visit (DR_GhiChu). A doctor sees only appointments booked with them.
 */
@Service
@RequiredArgsConstructor
public class DoctorAppointmentService {

    /** Which appointments the list shows. */
    public enum Range { TODAY, WEEK, ALL }

    static final String COMPLETED = "Completed";
    static final String TARGET = "Appointment";
    static final String VIEW_APPOINTMENT = "VIEW_APPOINTMENT";
    static final String RECORD_APPOINTMENT_RESULT = "RECORD_APPOINTMENT_RESULT";
    static final String SAVE_CARE_NOTE = "SAVE_CARE_NOTE";

    private static final LocalDateTime FAR_PAST = LocalDateTime.of(2000, 1, 1, 0, 0);
    private static final LocalDateTime FAR_FUTURE = LocalDateTime.of(2100, 1, 1, 0, 0);

    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;

    /** Today's counters, plus the appointments of today, this week (Monday to Sunday) or all, newest first for all. */
    @Transactional(readOnly = true)
    public DoctorAppointmentListResponse list(AuthenticatedUser user, Range range) {
        Integer doctorId = requireDoctorId(user);
        LocalDate today = LocalDate.now(AppointmentService.CLINIC_ZONE);
        List<AppointmentRow> todayRows = appointmentRepository.findRows(
                today.atStartOfDay(), today.plusDays(1).atStartOfDay(), doctorId);

        List<AppointmentRow> items = switch (range == null ? Range.TODAY : range) {
            case TODAY -> todayRows;
            case WEEK -> {
                LocalDate monday = today.with(DayOfWeek.MONDAY);
                yield appointmentRepository.findRows(monday.atStartOfDay(), monday.plusDays(7).atStartOfDay(), doctorId);
            }
            case ALL -> appointmentRepository.findRows(FAR_PAST, FAR_FUTURE, doctorId).reversed();
        };

        long checkedIn = todayRows.stream().filter(r -> r.checkInTime() != null).count();
        long completed = todayRows.stream().filter(r -> COMPLETED.equals(r.status())).count();
        return new DoctorAppointmentListResponse(today, todayRows.size(), checkedIn, completed, items);
    }

    /** One appointment of the doctor. Opening it is an access to medical data and is logged (BR-21). */
    @Transactional(readOnly = true)
    public DoctorAppointmentDetailResponse detail(AuthenticatedUser user, Integer appointmentId, String ip) {
        Appointment appointment = requireOwnAppointment(user, appointmentId);
        auditLogService.record(user.userId(), VIEW_APPOINTMENT, TARGET, appointmentId.longValue(), null, ip);
        return toDetail(appointment);
    }

    /**
     * UC-26: saves the result of a booked appointment whose patient has been checked in (UC-65).
     * The appointment becomes Completed and the patient and family can see the result.
     */
    @Transactional
    public DoctorAppointmentDetailResponse recordResult(AuthenticatedUser user, Integer appointmentId,
                                                        RecordResultRequest request, String ip) {
        Appointment appointment = requireOwnAppointment(user, appointmentId);
        if (!AppointmentService.BOOKED.equals(appointment.getStatus())) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_OPEN);
        }
        if (appointment.getCheckInTime() == null) {
            throw new ApiException(ErrorCode.NOT_CHECKED_IN);
        }
        appointment.setFindings(request.findings().trim());
        appointment.setConclusion(request.conclusion().trim());
        appointment.setStatus(COMPLETED);
        auditLogService.record(user.userId(), RECORD_APPOINTMENT_RESULT, TARGET, appointmentId.longValue(), null, ip);
        return toDetail(appointment);
    }

    /**
     * Saves the doctor's note on a completed appointment. The recommended frequency and re-examination date
     * are only notes: the system books nothing, the patient books as usual.
     */
    @Transactional
    public DoctorAppointmentDetailResponse saveCareNote(AuthenticatedUser user, Integer appointmentId,
                                                        SaveCareNoteRequest request, String ip) {
        Appointment appointment = requireOwnAppointment(user, appointmentId);
        if (!COMPLETED.equals(appointment.getStatus())) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_COMPLETED);
        }
        LocalDate reexam = request.suggestedReexamDate();
        if (reexam != null && !reexam.isAfter(appointment.getScheduledStart().toLocalDate())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "The re-examination date must be after the visit");
        }
        appointment.setFrequencyNote(request.frequencyNote().trim());
        appointment.setSuggestedReexamDate(reexam);
        auditLogService.record(user.userId(), SAVE_CARE_NOTE, TARGET, appointmentId.longValue(), null, ip);
        return toDetail(appointment);
    }

    private Integer requireDoctorId(AuthenticatedUser user) {
        return doctorRepository.findDoctorIdByUserId(user.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN, "Doctor profile not found"));
    }

    /** The appointment, if it is booked with this doctor; another doctor's appointment is answered as not found. */
    private Appointment requireOwnAppointment(AuthenticatedUser user, Integer appointmentId) {
        Integer doctorId = requireDoctorId(user);
        return appointmentRepository.findWithPeople(appointmentId)
                .filter(a -> doctorId.equals(a.getDoctor().getDoctorId()))
                .orElseThrow(() -> new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND));
    }

    private DoctorAppointmentDetailResponse toDetail(Appointment a) {
        Patient patient = a.getPatient();
        User patientUser = userRepository.findById(patient.getUserId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient account not found"));
        return new DoctorAppointmentDetailResponse(a.getAppointmentId(), a.getScheduledStart(), a.getScheduledEnd(),
                a.getStatus(), a.getCheckInTime(), a.getFindings(), a.getConclusion(), a.getFrequencyNote(),
                a.getSuggestedReexamDate(), patient.getPatientId(), patient.getPatientCode(), patientUser.getFullName(),
                patient.getGender(), patient.getDateOfBirth(), patientUser.getPhone(),
                a.getDoctor().getUser().getFullName());
    }
}
