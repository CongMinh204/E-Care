package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.dto.appointment.DoctorAppointmentDetailResponse;
import com.ecare.backend.dto.appointment.DoctorAppointmentListResponse;
import com.ecare.backend.dto.appointment.ExamVitals;
import com.ecare.backend.dto.appointment.PrescribingContextResponse;
import com.ecare.backend.dto.appointment.SaveCareNoteRequest;
import com.ecare.backend.dto.appointment.SaveExamRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.MedicalRecordRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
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
    static final String SAVE_EXAM_DRAFT = "SAVE_EXAM_DRAFT";
    static final String START_EXAM = "START_EXAM";
    static final String PATIENT_NOT_PRESENT = "PATIENT_NOT_PRESENT";
    static final String VIEW_PRESCRIBING_CONTEXT = "VIEW_PRESCRIBING_CONTEXT";
    static final String SAVE_CARE_NOTE = "SAVE_CARE_NOTE";
    static final String PATIENT_ACTIVATED = "PATIENT_ACTIVATED";
    private static final String PATIENT_INACTIVE = "Inactive";
    private static final String PATIENT_ACTIVE = "Active";

    private static final LocalDateTime FAR_PAST = LocalDateTime.of(2000, 1, 1, 0, 0);
    private static final LocalDateTime FAR_FUTURE = LocalDateTime.of(2100, 1, 1, 0, 0);

    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final VitalReadingRepository vitalReadingRepository;
    private final AuditLogService auditLogService;
    private final PrescriptionService prescriptionService;
    private final MedicalRecordRepository medicalRecordRepository;

    /**
     * Today's counters, plus one page of the appointments of today, this week (Monday to Sunday) or all
     * (newest first for all), searched by patient name, code or phone.
     */
    @Transactional(readOnly = true)
    public DoctorAppointmentListResponse list(AuthenticatedUser user, Range range, String query,
                                              Integer page, Integer size) {
        Integer doctorId = requireDoctorId(user);
        LocalDate today = LocalDate.now(AppointmentService.CLINIC_ZONE);
        List<AppointmentRow> todayRows = appointmentRepository.findRows(
                today.atStartOfDay(), today.plusDays(1).atStartOfDay(), doctorId);

        Range chosen = range == null ? Range.TODAY : range;
        LocalDate monday = today.with(DayOfWeek.MONDAY);
        LocalDateTime from = switch (chosen) {
            case TODAY -> today.atStartOfDay();
            case WEEK -> monday.atStartOfDay();
            case ALL -> FAR_PAST;
        };
        LocalDateTime to = switch (chosen) {
            case TODAY -> today.plusDays(1).atStartOfDay();
            case WEEK -> monday.plusDays(7).atStartOfDay();
            case ALL -> FAR_FUTURE;
        };
        Sort.Direction direction = chosen == Range.ALL ? Sort.Direction.DESC : Sort.Direction.ASC;
        Page<AppointmentRow> found = appointmentRepository.searchRows(from, to, doctorId,
                ListSearch.likePattern(query), null,
                ListSearch.page(page, size, Sort.by(direction, "scheduledStart", "appointmentId")));

        long checkedIn = todayRows.stream().filter(r -> r.checkInTime() != null).count();
        long completed = todayRows.stream().filter(r -> COMPLETED.equals(r.status())).count();
        // Today's queue: the patient in exam first, then the waiting ones by queue number.
        List<AppointmentRow> queue = todayRows.stream()
                .filter(r -> AppointmentService.BOOKED.equals(r.status()) && r.checkInTime() != null)
                .sorted(Comparator.comparing((AppointmentRow r) -> r.examStartedAt() == null)
                        .thenComparing(AppointmentRow::queueNumber, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        return new DoctorAppointmentListResponse(today, todayRows.size(), checkedIn, completed, queue,
                found.getContent(),
                found.getNumber(), found.getSize(), found.getTotalElements(), found.getTotalPages());
    }

    /** One appointment of the doctor. Opening it is an access to medical data and is logged (BR-21). */
    @Transactional(readOnly = true)
    public DoctorAppointmentDetailResponse detail(AuthenticatedUser user, Integer appointmentId, String ip) {
        Integer doctorId = requireDoctorId(user);
        Appointment appointment = appointmentRepository.findWithPeople(appointmentId)
                .orElseThrow(() -> new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND));
        boolean own = doctorId.equals(appointment.getDoctor().getDoctorId());
        if (!own && !treatsPatient(doctorId, appointment.getPatient())) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND);
        }
        auditLogService.record(user.userId(), VIEW_APPOINTMENT, TARGET, appointmentId.longValue(), null, ip);
        return toDetail(appointment, own);
    }

    /**
     * Another doctor's visit is shown read-only to a doctor who treats the patient: the responsible doctor or a
     * doctor who has examined the patient (Luật Khám bệnh, chữa bệnh 2023, Article 69.3a).
     */
    private boolean treatsPatient(Integer doctorId, Patient patient) {
        return doctorId.equals(patient.getResponsibleDoctorId())
                || appointmentRepository.doctorHasVisitWith(doctorId, patient.getPatientId());
    }

    /** "Call in": the checked-in patient enters the exam room. Calling an appointment already in exam is a no-op. */
    @Transactional
    public DoctorAppointmentDetailResponse startExam(AuthenticatedUser user, Integer appointmentId, String ip) {
        Appointment appointment = requireOpenCheckedIn(user, appointmentId);
        if (appointment.getExamStartedAt() == null) {
            appointment.setExamStartedAt(now());
            auditLogService.record(user.userId(), START_EXAM, TARGET, appointmentId.longValue(), null, ip);
        }
        return toDetail(appointment);
    }

    /**
     * Allergies and current medicines of the patient, for the doctor writing the prescription in this visit
     * (also when the doctor is not the responsible doctor). Viewing medical data is logged (BR-21).
     */
    @Transactional(readOnly = true)
    public PrescribingContextResponse prescribingContext(AuthenticatedUser user, Integer appointmentId, String ip) {
        Appointment appointment = requireOwnAppointment(user, appointmentId);
        Integer patientId = appointment.getPatient().getPatientId();
        String allergies = medicalRecordRepository.findByPatientPatientId(patientId)
                .map(r -> blankToNull(r.getAllergies()))
                .orElse(null);
        auditLogService.record(user.userId(), VIEW_PRESCRIBING_CONTEXT, TARGET, appointmentId.longValue(), null, ip);
        return new PrescribingContextResponse(allergies, prescriptionService.activeItemsOfPatient(patientId),
                appointment.getDoctor().getDoctorId().equals(appointment.getPatient().getResponsibleDoctorId()));
    }

    /**
     * The called patient did not come into the room: the visit goes back to waiting, at the end of the doctor's
     * queue (a new number), so the doctor can call the next patient. A draft note is kept. If the patient never
     * comes back, Staff can mark the visit as NoShow.
     */
    @Transactional
    public DoctorAppointmentDetailResponse patientNotPresent(AuthenticatedUser user, Integer appointmentId,
                                                             String ip) {
        Appointment appointment = requireOpenCheckedIn(user, appointmentId);
        if (appointment.getExamStartedAt() == null) {
            throw new ApiException(ErrorCode.EXAM_NOT_STARTED);
        }
        // Same lock as check-in, so a check-in at the same moment does not get the same number.
        Integer doctorId = appointment.getDoctor().getDoctorId();
        doctorRepository.lockById(doctorId);
        LocalDate day = appointment.getScheduledStart().toLocalDate();
        int queueNumber = appointmentRepository.maxQueueNumber(doctorId, day.atStartOfDay(),
                day.plusDays(1).atStartOfDay()) + 1;
        appointment.setExamStartedAt(null);
        appointment.setQueueNumber(queueNumber);
        auditLogService.record(user.userId(), PATIENT_NOT_PRESENT, TARGET, appointmentId.longValue(), null, ip);
        return toDetail(appointment);
    }

    /**
     * UC-26: saves the exam note of a booked appointment whose patient has been checked in (UC-65) and called in.
     * A draft keeps the appointment Booked: the patient and family do not see it. Completing needs a diagnosis
     * and a conclusion; the appointment becomes Completed and the patient and family can see the result.
     * The vital signs are kept as one VitalReading of the visit (recorded by the doctor, no device).
     */
    @Transactional
    public DoctorAppointmentDetailResponse saveExam(AuthenticatedUser user, Integer appointmentId,
                                                    SaveExamRequest request, String ip) {
        Appointment appointment = requireOpenCheckedIn(user, appointmentId);
        if (appointment.getExamStartedAt() == null) {
            throw new ApiException(ErrorCode.EXAM_NOT_STARTED);
        }
        // "No re-examination" clears the date; a draft may leave the choice open.
        Boolean reexamNeeded = request.reexamNeeded();
        LocalDate reexam = Boolean.FALSE.equals(reexamNeeded) ? null : request.suggestedReexamDate();
        if (reexam != null && !reexam.isAfter(appointment.getScheduledStart().toLocalDate())) {
            throw new ApiException(ErrorCode.REEXAM_DATE_NOT_AFTER_VISIT);
        }
        String diagnosis = blankToNull(request.diagnosis());
        String conclusion = blankToNull(request.conclusion());
        if (request.complete() && (diagnosis == null || conclusion == null)) {
            throw new ApiException(ErrorCode.EXAM_INCOMPLETE);
        }
        if (request.complete() && reexamNeeded == null) {
            throw new ApiException(ErrorCode.REEXAM_CHOICE_REQUIRED);
        }
        if (request.complete() && reexamNeeded && reexam == null) {
            throw new ApiException(ErrorCode.REEXAM_DATE_REQUIRED);
        }
        appointment.setSymptoms(blankToNull(request.symptoms()));
        appointment.setFindings(blankToNull(request.findings()));
        appointment.setDiagnosis(diagnosis);
        appointment.setConclusion(conclusion);
        appointment.setAdvice(blankToNull(request.advice()));
        appointment.setSuggestedReexamDate(reexam);
        saveVitals(user, appointment, request.vitals());
        if (request.complete()) {
            // The prescription of the visit is created with the result, in the same transaction: if it is not
            // valid, the visit is not completed either.
            if (request.medicines() != null && !request.medicines().isEmpty()) {
                prescriptionService.createForVisit(user.userId(), ip, appointment, diagnosis, request.medicines());
            }
            appointment.setStatus(COMPLETED);
            activatePatient(user, appointment.getPatient(), ip);
        }
        auditLogService.recordInTransaction(user.userId(), request.complete() ? RECORD_APPOINTMENT_RESULT : SAVE_EXAM_DRAFT,
                TARGET, appointmentId.longValue(), null, ip);
        return toDetail(appointment);
    }

    /**
     * The first completed visit makes the patient profile Active (one way: nothing sets it back to Inactive).
     * It runs in the transaction of the visit, so a visit that is not completed leaves the patient Inactive.
     */
    private void activatePatient(AuthenticatedUser user, Patient patient, String ip) {
        if (!PATIENT_INACTIVE.equals(patient.getStatus())) {
            return;
        }
        patient.setStatus(PATIENT_ACTIVE);
        auditLogService.recordInTransaction(user.userId(), PATIENT_ACTIVATED, "Patient",
                patient.getPatientId().longValue(),
                "Patient " + patient.getPatientCode() + " status: 'Inactive' -> 'Active' (first completed visit)", ip);
    }

    /** Creates, updates or (when every value is empty) deletes the vital reading of the visit. */
    private void saveVitals(AuthenticatedUser user, Appointment appointment, ExamVitals vitals) {
        Optional<VitalReading> existing =
                vitalReadingRepository.findFirstByAppointmentIdOrderByIdDesc(appointment.getAppointmentId());
        if (vitals == null || vitals.isEmpty()) {
            existing.ifPresent(vitalReadingRepository::delete);
            return;
        }
        VitalReading reading = existing.orElseGet(() -> {
            VitalReading created = new VitalReading();
            created.setPatient(appointment.getPatient());
            created.setAppointmentId(appointment.getAppointmentId());
            created.setRecordedBy(userRepository.getReferenceById(user.userId()));
            created.setIsSimulated(false);
            return created;
        });
        reading.setHeartRate(vitals.heartRate());
        reading.setSystolicBp(vitals.systolicBp());
        reading.setDiastolicBp(vitals.diastolicBp());
        reading.setTemperature(vitals.temperature());
        reading.setSpo2(vitals.spo2());
        reading.setMeasuredAt(now());
        vitalReadingRepository.save(reading);
    }

    /** The doctor's own appointment, still Booked and checked in. */
    private Appointment requireOpenCheckedIn(AuthenticatedUser user, Integer appointmentId) {
        Appointment appointment = requireOwnAppointment(user, appointmentId);
        if (!AppointmentService.BOOKED.equals(appointment.getStatus())) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_OPEN);
        }
        if (appointment.getCheckInTime() == null) {
            throw new ApiException(ErrorCode.NOT_CHECKED_IN);
        }
        return appointment;
    }

    private static LocalDateTime now() {
        // DATETIME2(0) keeps whole seconds.
        return LocalDateTime.now(AppointmentService.CLINIC_ZONE).truncatedTo(ChronoUnit.SECONDS);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    /**
     * Saves the doctor's note on a completed appointment. The recommended frequency is a note and the
     * re-examination date can be changed or cleared: the system books nothing, the patient books as usual and
     * is reminded before the date (ReexamReminderScheduler).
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
            throw new ApiException(ErrorCode.REEXAM_DATE_NOT_AFTER_VISIT);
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
        return toDetail(a, true);
    }

    /**
     * {@code own} false: another doctor's visit, read-only. Its note is shown only once the visit is completed;
     * a draft stays with the doctor who writes it.
     */
    private DoctorAppointmentDetailResponse toDetail(Appointment a, boolean own) {
        Patient patient = a.getPatient();
        User patientUser = userRepository.findById(patient.getUserId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient account not found"));
        if (!own && !COMPLETED.equals(a.getStatus())) {
            return new DoctorAppointmentDetailResponse(a.getAppointmentId(), a.getScheduledStart(),
                    a.getScheduledEnd(), a.getStatus(), a.getCheckInTime(), a.getQueueNumber(), a.getExamStartedAt(),
                    a.getReason(), null, null, null, null, null, null, null, null, patient.getPatientId(),
                    patient.getPatientCode(), patientUser.getFullName(), patient.getGender(),
                    patient.getDateOfBirth(), patientUser.getPhone(), a.getDoctor().getUser().getFullName(),
                    List.of(), false);
        }
        ExamVitals vitals = vitalReadingRepository.findFirstByAppointmentIdOrderByIdDesc(a.getAppointmentId())
                .map(v -> new ExamVitals(v.getHeartRate(), v.getSystolicBp(), v.getDiastolicBp(), v.getTemperature(),
                        v.getSpo2()))
                .orElse(null);
        return new DoctorAppointmentDetailResponse(a.getAppointmentId(), a.getScheduledStart(), a.getScheduledEnd(),
                a.getStatus(), a.getCheckInTime(), a.getQueueNumber(), a.getExamStartedAt(), a.getReason(),
                a.getSymptoms(), vitals, a.getFindings(), a.getDiagnosis(), a.getConclusion(), a.getAdvice(),
                a.getFrequencyNote(),
                a.getSuggestedReexamDate(), patient.getPatientId(), patient.getPatientCode(), patientUser.getFullName(),
                patient.getGender(), patient.getDateOfBirth(), patientUser.getPhone(),
                a.getDoctor().getUser().getFullName(),
                prescriptionService.itemsOfAppointments(List.of(a.getAppointmentId()))
                        .getOrDefault(a.getAppointmentId(), List.of()),
                own);
    }

}
