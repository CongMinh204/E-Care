package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.AppointmentResponse;
import com.ecare.backend.dto.appointment.BookablePatientResponse;
import com.ecare.backend.dto.appointment.BookingDoctorResponse;
import com.ecare.backend.dto.appointment.CreateAppointmentRequest;
import com.ecare.backend.dto.appointment.DaySlotsResponse;
import com.ecare.backend.dto.appointment.SlotResponse;
import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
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
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-10 Book Medical Appointment and the patient's appointment list (mock-ups ND/NN_DatLichKham, ND/NN_LichKham).
 * The elderly user books for themself; a family member books for a patient with an accepted family link.
 * Free slots come from the doctor's Active shifts (entered by Staff) minus appointments that are not cancelled.
 * The system confirms a booking at once (status Booked); Staff do not arrange appointments.
 *
 * <p>Booking rules, so that one person cannot fill a doctor's schedule:
 * <ul>
 *   <li>same-day booking is allowed, but a slot must start at least {@link #MIN_LEAD} from now (time to travel
 *       and to check in); the window is {@link #MAX_DAYS} days, today included;</li>
 *   <li>at most one appointment (not cancelled) per patient per day;</li>
 *   <li>at most {@link #MAX_UPCOMING} booked appointments per patient that have not started yet.</li>
 * </ul>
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
    /** Booked appointments a patient may have at once that have not started yet. */
    static final int MAX_UPCOMING = 2;
    /** A slot can be booked only if it starts at least this long after now. */
    static final Duration MIN_LEAD = Duration.ofHours(1);
    static final String BOOKED = "Booked";
    static final String CANCELLED = "Cancelled";

    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final UserRepository userRepository;
    private final WorkScheduleRepository workScheduleRepository;
    private final PrescriptionService prescriptionService;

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
        LocalDateTime now = LocalDateTime.now(CLINIC_ZONE);
        LocalDate today = now.toLocalDate();
        return patients.stream()
                .map(p -> {
                    int upcoming = (int) appointmentRepository.countPatientUpcoming(p.getPatientId(), now);
                    // Days from today that already have an appointment (one appointment per day).
                    List<LocalDate> bookedDates = appointmentRepository
                            .findActiveStartsFrom(p.getPatientId(), today.atStartOfDay()).stream()
                            .map(LocalDateTime::toLocalDate)
                            .distinct()
                            .toList(); // already sorted by the query
                    return new BookablePatientResponse(p.getPatientId(), names.get(p.getUserId()),
                            p.getDateOfBirth(), p.getGender(), upcoming, MAX_UPCOMING, bookedDates);
                })
                .toList();
    }

    /**
     * Active doctors with their earliest free slot. With a specialty, only that specialty's doctors, earliest
     * free slot first (booking "by specialty": the patient chooses among the doctors who are free soonest);
     * without one, every doctor by name (booking "by doctor").
     * With a patient, the earliest free slot skips the days that patient already has an appointment
     * (one appointment per day), so it matches the days the time step offers.
     */
    @Transactional(readOnly = true)
    public List<BookingDoctorResponse> listDoctors(AuthenticatedUser user, String specialty, Integer patientId) {
        LocalDate first = firstBookableDay();
        LocalDate last = lastBookableDay();
        Set<LocalDate> busyDays = new HashSet<>();
        if (patientId != null) {
            requireBookablePatient(user, patientId);
            appointmentRepository.findActiveStartsFrom(patientId, first.atStartOfDay()).stream()
                    .map(LocalDateTime::toLocalDate)
                    .forEach(busyDays::add);
        }
        boolean bySpecialty = specialty != null && !specialty.isBlank();
        List<BookingDoctorResponse> doctors = doctorRepository.findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus.Active)
                .stream()
                .filter(d -> !bySpecialty || d.getSpecialty().equalsIgnoreCase(specialty.trim()))
                .map(d -> BookingDoctorResponse.from(d, nextFreeSlot(d, first, last, busyDays)))
                .toList();
        if (!bySpecialty) {
            return doctors;
        }
        return doctors.stream()
                .sorted(Comparator.comparing(BookingDoctorResponse::nextFreeSlot,
                        Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    /** Specialties of the active doctors, by name. */
    @Transactional(readOnly = true)
    public List<String> listSpecialties() {
        return doctorRepository.findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus.Active).stream()
                .map(Doctor::getSpecialty)
                .distinct()
                .sorted(String.CASE_INSENSITIVE_ORDER)
                .toList();
    }

    /**
     * Slots of one doctor for {@code days} days starting at {@code from} (today when empty).
     * A slot is available only inside the booking window (from now + {@link #MIN_LEAD}, {@link #MAX_DAYS} days
     * with today) and free.
     */
    @Transactional(readOnly = true)
    public List<DaySlotsResponse> listSlots(Integer doctorId, LocalDate from, Integer days) {
        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND));
        LocalDate first = from != null ? from : firstBookableDay();
        int count = days == null ? DEFAULT_DAYS : Math.clamp(days, 1, MAX_DAYS);
        return slotsOf(doctor, first, first.plusDays(count - 1L));
    }

    private List<DaySlotsResponse> slotsOf(Doctor doctor, LocalDate first, LocalDate last) {
        Integer doctorId = doctor.getDoctorId();

        Map<LocalDate, List<WorkSchedule>> shiftsByDay = activeShifts(doctor, first, last).stream()
                .collect(Collectors.groupingBy(WorkSchedule::getWorkDate));
        List<Appointment> taken = appointmentRepository.findDoctorAppointmentsOverlapping(
                doctorId, first.atStartOfDay(), last.plusDays(1).atStartOfDay());
        LocalDateTime earliestStart = earliestBookableStart();
        LocalDate lastBookable = lastBookableDay();

        List<DaySlotsResponse> result = new ArrayList<>();
        for (LocalDate day = first; !day.isAfter(last); day = day.plusDays(1)) {
            List<SlotResponse> slots = new ArrayList<>();
            for (WorkSchedule shift : shiftsByDay.getOrDefault(day, List.of())) {
                for (LocalDateTime start : slotStarts(shift)) {
                    LocalDateTime end = start.plus(SLOT_LENGTH);
                    boolean inWindow = !start.isBefore(earliestStart) && !day.isAfter(lastBookable);
                    boolean available = inWindow && !overlapsAny(start, end, taken);
                    slots.add(new SlotResponse(start, end, available));
                }
            }
            result.add(new DaySlotsResponse(day, slots));
        }
        return result;
    }

    /**
     * Start of the doctor's earliest free slot from {@code first} to {@code last}, skipping {@code busyDays};
     * null when there is none.
     */
    private LocalDateTime nextFreeSlot(Doctor doctor, LocalDate first, LocalDate last, Set<LocalDate> busyDays) {
        return slotsOf(doctor, first, last).stream()
                .filter(day -> !busyDays.contains(day.date()))
                .flatMap(day -> day.slots().stream())
                .filter(SlotResponse::available)
                .map(SlotResponse::start)
                .findFirst()
                .orElse(null);
    }

    /** Books a free slot; the appointment is confirmed at once. */
    @Transactional
    public AppointmentResponse book(AuthenticatedUser user, CreateAppointmentRequest request) {
        requireBookablePatient(user, request.patientId());
        // Locks the patient row: two bookings for the same patient cannot both pass the limits below.
        Patient patient = patientRepository.lockById(request.patientId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient not found"));
        LocalDateTime start = request.start();
        LocalDateTime end = start.plus(SLOT_LENGTH);
        LocalDate day = start.toLocalDate();

        // Locks the doctor row: two people booking the same doctor are handled one after the other.
        Doctor doctor = doctorRepository.lockById(request.doctorId())
                .filter(d -> d.getUser().getStatus() == UserStatus.Active)
                .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND));

        boolean isSlotOfShift = activeShifts(doctor, start.toLocalDate(), start.toLocalDate()).stream()
                .anyMatch(shift -> slotStarts(shift).contains(start));
        boolean inWindow = !start.isBefore(earliestBookableStart()) && !day.isAfter(lastBookableDay());
        if (!isSlotOfShift || !inWindow) {
            throw new ApiException(ErrorCode.SLOT_NOT_AVAILABLE);
        }
        if (!appointmentRepository.findDoctorAppointmentsOverlapping(doctor.getDoctorId(), start, end).isEmpty()) {
            throw new ApiException(ErrorCode.SLOT_NOT_AVAILABLE);
        }
        if (appointmentRepository.patientHasOverlapping(patient.getPatientId(), start, end)) {
            throw new ApiException(ErrorCode.PATIENT_TIME_CONFLICT);
        }
        if (appointmentRepository.countPatientActiveBetween(patient.getPatientId(),
                day.atStartOfDay(), day.plusDays(1).atStartOfDay()) > 0) {
            throw new ApiException(ErrorCode.PATIENT_DAY_LIMIT);
        }
        if (appointmentRepository.countPatientUpcoming(patient.getPatientId(),
                LocalDateTime.now(CLINIC_ZONE)) >= MAX_UPCOMING) {
            throw new ApiException(ErrorCode.PATIENT_UPCOMING_LIMIT);
        }

        Appointment appointment = new Appointment();
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setScheduledBy(user.userId());
        appointment.setScheduledStart(start);
        appointment.setScheduledEnd(end);
        appointment.setStatus(BOOKED);
        appointment.setReason(blankToNull(request.reason()));
        return AppointmentResponse.from(appointmentRepository.save(appointment));
    }

    /** All appointments of a patient, newest first, with results of completed ones. */
    @Transactional(readOnly = true)
    public List<AppointmentResponse> listAppointments(AuthenticatedUser user, Integer patientId) {
        Patient patient = requireBookablePatient(user, patientId);
        List<Appointment> appointments = appointmentRepository.findAllOfPatient(patient.getPatientId());
        // Medicines of all the visits in one lookup (not one query per appointment).
        Map<Integer, List<PrescriptionItemResponse>> medicines = prescriptionService.itemsOfAppointments(
                appointments.stream().map(Appointment::getAppointmentId).toList());
        return appointments.stream()
                .map(a -> AppointmentResponse.from(a, medicines.getOrDefault(a.getAppointmentId(), List.of())))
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

    /** Same-day booking is allowed: the window starts today. */
    static LocalDate firstBookableDay() {
        return LocalDate.now(CLINIC_ZONE);
    }

    /** The earliest slot start that can still be booked: now + {@link #MIN_LEAD}. */
    static LocalDateTime earliestBookableStart() {
        return LocalDateTime.now(CLINIC_ZONE).plus(MIN_LEAD);
    }

    /** Last day of the booking window: {@link #MAX_DAYS} days counting today. */
    static LocalDate lastBookableDay() {
        return LocalDate.now(CLINIC_ZONE).plusDays(MAX_DAYS - 1L);
    }

    private static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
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
