package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.AppointmentResponse;
import com.ecare.backend.dto.appointment.BookablePatientResponse;
import com.ecare.backend.dto.appointment.BookingDoctorResponse;
import com.ecare.backend.dto.appointment.CreateAppointmentRequest;
import com.ecare.backend.dto.appointment.DaySlotsResponse;
import com.ecare.backend.dto.appointment.SlotResponse;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.entity.WorkSchedule;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.WorkScheduleRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-10 Book Medical Appointment and the patient's appointment list (mock-ups ND/NN_DatLichKham, ND/NN_LichKham).
 * The elderly user books for themself; a family member books for a patient with an accepted family link.
 * Free slots come from the doctor's Active shifts (entered by Staff) minus appointments that are not cancelled.
 * The system confirms a booking at once (status Booked); Staff do not arrange appointments.
 */
@Service
@RequiredArgsConstructor
public class AppointmentService {

    /** Length of one appointment slot. */
    static final Duration SLOT_LENGTH = Duration.ofMinutes(30);
    /** The center's local time: shifts and appointment times are stored in this time zone. */
    static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    static final int DEFAULT_DAYS = 7;
    static final int MAX_DAYS = 14;
    static final String BOOKED = "Booked";

    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final UserRepository userRepository;
    private final WorkScheduleRepository workScheduleRepository;

    /** The patients the logged-in user may book for. */
    @Transactional(readOnly = true)
    public List<BookablePatientResponse> listBookablePatients(AuthenticatedUser user) {
        List<Patient> patients;
        if (user.role() == UserRole.ELDERLY) {
            patients = patientRepository.findByUserId(user.userId()).map(List::of).orElse(List.of());
        } else if (user.role() == UserRole.FAMILY_MEMBER) {
            patients = familyLinkRepository.findAcceptedPatients(user.userId());
        } else {
            throw new ApiException(ErrorCode.FORBIDDEN, "Only elderly users and family members book appointments");
        }
        Map<Integer, String> names = userRepository.findAllById(patients.stream().map(Patient::getUserId).toList())
                .stream()
                .collect(Collectors.toMap(User::getUserId, User::getFullName));
        return patients.stream()
                .map(p -> new BookablePatientResponse(p.getPatientId(), names.get(p.getUserId()),
                        p.getDateOfBirth(), p.getGender()))
                .toList();
    }

    /** Active doctors, by name. */
    @Transactional(readOnly = true)
    public List<BookingDoctorResponse> listDoctors() {
        return doctorRepository.findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus.Active).stream()
                .map(BookingDoctorResponse::from)
                .toList();
    }

    /** Slots of one doctor for {@code days} days starting at {@code from} (today when empty). */
    @Transactional(readOnly = true)
    public List<DaySlotsResponse> listSlots(Integer doctorId, LocalDate from, Integer days) {
        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND));
        LocalDate first = from != null ? from : LocalDate.now(CLINIC_ZONE);
        int count = days == null ? DEFAULT_DAYS : Math.clamp(days, 1, MAX_DAYS);
        LocalDate last = first.plusDays(count - 1L);

        Map<LocalDate, List<WorkSchedule>> shiftsByDay = activeShifts(doctor, first, last).stream()
                .collect(Collectors.groupingBy(WorkSchedule::getWorkDate));
        List<Appointment> taken = appointmentRepository.findDoctorAppointmentsOverlapping(
                doctorId, first.atStartOfDay(), last.plusDays(1).atStartOfDay());
        LocalDateTime now = LocalDateTime.now(CLINIC_ZONE);

        List<DaySlotsResponse> result = new ArrayList<>();
        for (LocalDate day = first; !day.isAfter(last); day = day.plusDays(1)) {
            List<SlotResponse> slots = new ArrayList<>();
            for (WorkSchedule shift : shiftsByDay.getOrDefault(day, List.of())) {
                for (LocalDateTime start : slotStarts(shift)) {
                    LocalDateTime end = start.plus(SLOT_LENGTH);
                    boolean available = start.isAfter(now) && !overlapsAny(start, end, taken);
                    slots.add(new SlotResponse(start, end, available));
                }
            }
            result.add(new DaySlotsResponse(day, slots));
        }
        return result;
    }

    /** Books a free slot; the appointment is confirmed at once. */
    @Transactional
    public AppointmentResponse book(AuthenticatedUser user, CreateAppointmentRequest request) {
        Patient patient = requireBookablePatient(user, request.patientId());
        LocalDateTime start = request.start();
        LocalDateTime end = start.plus(SLOT_LENGTH);

        // Locks the doctor row: two people booking the same doctor are handled one after the other.
        Doctor doctor = doctorRepository.lockById(request.doctorId())
                .filter(d -> d.getUser().getStatus() == UserStatus.Active)
                .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND));

        boolean isSlotOfShift = activeShifts(doctor, start.toLocalDate(), start.toLocalDate()).stream()
                .anyMatch(shift -> slotStarts(shift).contains(start));
        if (!isSlotOfShift || !start.isAfter(LocalDateTime.now(CLINIC_ZONE))) {
            throw new ApiException(ErrorCode.SLOT_NOT_AVAILABLE);
        }
        if (!appointmentRepository.findDoctorAppointmentsOverlapping(doctor.getDoctorId(), start, end).isEmpty()) {
            throw new ApiException(ErrorCode.SLOT_NOT_AVAILABLE);
        }
        if (appointmentRepository.patientHasOverlapping(patient.getPatientId(), start, end)) {
            throw new ApiException(ErrorCode.PATIENT_TIME_CONFLICT);
        }

        Appointment appointment = new Appointment();
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setScheduledBy(user.userId());
        appointment.setScheduledStart(start);
        appointment.setScheduledEnd(end);
        appointment.setStatus(BOOKED);
        return AppointmentResponse.from(appointmentRepository.save(appointment));
    }

    /** All appointments of a patient, newest first, with results of completed ones. */
    @Transactional(readOnly = true)
    public List<AppointmentResponse> listAppointments(AuthenticatedUser user, Integer patientId) {
        Patient patient = requireBookablePatient(user, patientId);
        return appointmentRepository.findAllOfPatient(patient.getPatientId()).stream()
                .map(AppointmentResponse::from)
                .toList();
    }

    /** The patient, if the user is that elderly user or a family member with an accepted link (BR-02). */
    private Patient requireBookablePatient(AuthenticatedUser user, Integer patientId) {
        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient not found"));
        boolean allowed = switch (user.role()) {
            case ELDERLY -> user.userId().equals(patient.getUserId());
            case FAMILY_MEMBER -> familyLinkRepository.hasAcceptedFamilyLink(user.userId(), patientId);
            default -> false;
        };
        if (!allowed) {
            throw new ApiException(ErrorCode.FORBIDDEN, "No access to this patient's appointments");
        }
        return patient;
    }

    private List<WorkSchedule> activeShifts(Doctor doctor, LocalDate from, LocalDate to) {
        return workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                doctor.getUser().getUserId(), WorkScheduleService.ACTIVE, from, to);
    }

    /** Starts of the 30-minute slots that fit completely inside a shift. */
    private static List<LocalDateTime> slotStarts(WorkSchedule shift) {
        LocalDateTime shiftEnd = shift.getWorkDate().atTime(shift.getEndTime());
        List<LocalDateTime> starts = new ArrayList<>();
        for (LocalDateTime t = shift.getWorkDate().atTime(shift.getStartTime());
             !t.plus(SLOT_LENGTH).isAfter(shiftEnd); t = t.plus(SLOT_LENGTH)) {
            starts.add(t);
        }
        return starts;
    }

    private static boolean overlapsAny(LocalDateTime start, LocalDateTime end, List<Appointment> appointments) {
        return appointments.stream()
                .anyMatch(a -> a.getScheduledStart().isBefore(end) && a.getScheduledEnd().isAfter(start));
    }
}
