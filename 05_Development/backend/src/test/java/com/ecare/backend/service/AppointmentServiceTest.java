package com.ecare.backend.service;

import com.ecare.backend.controller.AppointmentController;
import com.ecare.backend.dto.appointment.AppointmentResponse;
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
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AppointmentServiceTest {

    private static final int DOCTOR_ID = 1;
    private static final int DOCTOR_USER_ID = 3;
    private static final int PATIENT_ID = 7;
    private static final int ELDERLY_USER_ID = 6;

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private DoctorRepository doctorRepository;
    @Mock private PatientRepository patientRepository;
    @Mock private FamilyLinkRepository familyLinkRepository;
    @Mock private PrescriptionService prescriptionService;
    @Mock private UserRepository userRepository;
    @Mock private WorkScheduleRepository workScheduleRepository;

    private AppointmentService service;
    private Doctor doctor;
    private Patient patient;
    /** A day in the future, so that no slot is in the past. */
    private LocalDate day;
    private final AuthenticatedUser elderly = new AuthenticatedUser(ELDERLY_USER_ID, "Elderly", UserRole.ELDERLY);

    @BeforeEach
    void setUp() {
        service = new AppointmentService(appointmentRepository, doctorRepository, patientRepository,
                familyLinkRepository, userRepository, workScheduleRepository, prescriptionService);
        User doctorUser = new User();
        doctorUser.setUserId(DOCTOR_USER_ID);
        doctorUser.setFullName("BS. Test");
        doctorUser.setStatus(UserStatus.Active);
        doctor = new Doctor();
        doctor.setDoctorId(DOCTOR_ID);
        doctor.setUser(doctorUser);
        doctor.setSpecialty("Nội tổng quát");
        doctor.setRoom("203");
        patient = new Patient();
        patient.setPatientId(PATIENT_ID);
        patient.setUserId(ELDERLY_USER_ID);
        day = LocalDate.now(AppointmentService.CLINIC_ZONE).plusDays(3);
    }

    @Test
    void familyPatientResponseIncludesGenderFromLinkedPatient() {
        var family = new AuthenticatedUser(9, "Family", UserRole.FAMILY_MEMBER);
        User account = new User();
        account.setUserId(ELDERLY_USER_ID);
        account.setFullName("Test Patient");
        patient.setGender("Female");
        patient.setDateOfBirth(LocalDate.of(1952, 4, 12));
        when(familyLinkRepository.findAcceptedPatients(family.userId())).thenReturn(List.of(patient));
        when(userRepository.findAllById(List.of(ELDERLY_USER_ID))).thenReturn(List.of(account));

        var response = new AppointmentController(service, org.mockito.Mockito.mock(AppointmentCancelService.class),
                org.mockito.Mockito.mock(VisitResultPdfService.class)).bookablePatients(family);
        var payload = JsonMapper.builder().build().valueToTree(response.getBody()).path("payload");
        assertThat(payload.size()).isEqualTo(1);
        assertThat(payload.get(0).path("patientId").asInt()).isEqualTo(PATIENT_ID);
        assertThat(payload.get(0).path("fullName").asString()).isEqualTo("Test Patient");
        assertThat(payload.get(0).path("gender").asString()).isEqualTo("Female");
        assertThat(payload.get(0).path("upcomingCount").asInt()).isZero();
        assertThat(payload.get(0).path("maxUpcoming").asInt()).isPositive();
        assertThat(payload.get(0).path("bookedDates").isArray()).isTrue();
    }

    @Test
    void bookablePatientListsEachBookedDayOnceFromTheDatabaseQuery() {
        User elderlyUser = new User();
        elderlyUser.setUserId(ELDERLY_USER_ID);
        elderlyUser.setFullName("Nguyễn Thị Lan");
        when(patientRepository.findByUserId(ELDERLY_USER_ID)).thenReturn(Optional.of(patient));
        when(userRepository.findAllById(any())).thenReturn(List.of(elderlyUser));
        when(appointmentRepository.countPatientUpcoming(eq(PATIENT_ID), any())).thenReturn(0L);
        // Two appointments on the same day (one completed earlier today, one later) and one on another day.
        LocalDate today = LocalDate.now(AppointmentService.CLINIC_ZONE);
        when(appointmentRepository.findActiveStartsFrom(PATIENT_ID, today.atStartOfDay())).thenReturn(List.of(
                today.atTime(7, 0), today.atTime(15, 0), day.atTime(9, 30)));

        var result = service.listBookablePatients(elderly);

        assertThat(result).hasSize(1);
        assertThat(result.getFirst().bookedDates()).containsExactly(today, day);
    }

    @Test
    void morningShiftGivesNineHalfHourSlotsAndTakenSlotIsUnavailable() {
        when(doctorRepository.findById(DOCTOR_ID)).thenReturn(Optional.of(doctor));
        when(workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                DOCTOR_USER_ID, "Active", day, day)).thenReturn(List.of(morningShift()));
        when(appointmentRepository.findDoctorAppointmentsOverlapping(eq(DOCTOR_ID), any(), any()))
                .thenReturn(List.of(appointmentAt(day.atTime(8, 0))));

        List<DaySlotsResponse> result = service.listSlots(DOCTOR_ID, day, 1);

        List<SlotResponse> slots = result.getFirst().slots();
        assertThat(slots).hasSize(9);
        assertThat(slots.getFirst().start()).isEqualTo(day.atTime(7, 0));
        assertThat(slots.getLast().end()).isEqualTo(day.atTime(11, 30));
        assertThat(slots).filteredOn(s -> !s.available())
                .extracting(SlotResponse::start)
                .containsExactly(day.atTime(8, 0));
    }

    @Test
    void elderlyBooksFreeSlotAndItIsConfirmedAtOnce() {
        LocalDateTime start = day.atTime(9, 30);
        stubBookingUpToSlotCheck();
        when(appointmentRepository.findDoctorAppointmentsOverlapping(DOCTOR_ID, start, start.plusMinutes(30)))
                .thenReturn(List.of());
        when(appointmentRepository.patientHasOverlapping(PATIENT_ID, start, start.plusMinutes(30)))
                .thenReturn(false);
        stubLimitsNotReached(start);
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));

        AppointmentResponse result = service.book(elderly,
                new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start, "  Đau đầu, chóng mặt  "));

        ArgumentCaptor<Appointment> saved = ArgumentCaptor.forClass(Appointment.class);
        verify(appointmentRepository).save(saved.capture());
        assertThat(saved.getValue().getStatus()).isEqualTo("Booked");
        assertThat(saved.getValue().getScheduledBy()).isEqualTo(ELDERLY_USER_ID);
        assertThat(result.end()).isEqualTo(day.atTime(10, 0));
        assertThat(result.room()).isEqualTo("203");
        assertThat(saved.getValue().getReason()).isEqualTo("Đau đầu, chóng mặt");
    }

    @Test
    void slotsOfTodayOpenOnlyFromOneHourAfterNow() {
        LocalDate today = LocalDate.now(AppointmentService.CLINIC_ZONE);
        WorkSchedule shift = wholeDayShift(today);
        when(doctorRepository.findById(DOCTOR_ID)).thenReturn(Optional.of(doctor));
        when(workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                DOCTOR_USER_ID, "Active", today, today)).thenReturn(List.of(shift));
        when(appointmentRepository.findDoctorAppointmentsOverlapping(eq(DOCTOR_ID), any(), any())).thenReturn(List.of());
        LocalDateTime now = LocalDateTime.now(AppointmentService.CLINIC_ZONE);

        List<SlotResponse> slots = service.listSlots(DOCTOR_ID, today, 1).getFirst().slots();

        // A minute of margin on each side, so the test does not depend on the exact moment it runs.
        assertThat(slots).filteredOn(s -> s.start().isBefore(now.plusMinutes(59))).noneMatch(SlotResponse::available);
        assertThat(slots).filteredOn(s -> s.start().isAfter(now.plusMinutes(61))).allMatch(SlotResponse::available);
    }

    @Test
    void bookingASlotLessThanOneHourAwayIsRefused() {
        day = LocalDate.now(AppointmentService.CLINIC_ZONE);
        LocalDateTime start = day.atStartOfDay(); // always earlier than now + 1 hour
        stubBookingUpToSlotCheck();
        when(workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                DOCTOR_USER_ID, "Active", day, day)).thenReturn(List.of(wholeDayShift(day)));

        assertThatThrownBy(() -> service.book(elderly, new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start, null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.SLOT_NOT_AVAILABLE);
    }

    /** A shift from 00:00 to 23:30, so that some slots of today are always before and after now + 1 hour. */
    private WorkSchedule wholeDayShift(LocalDate date) {
        WorkSchedule shift = new WorkSchedule();
        shift.setWorkDate(date);
        shift.setStartTime(LocalTime.MIDNIGHT);
        shift.setEndTime(LocalTime.of(23, 30));
        shift.setStatus("Active");
        return shift;
    }

    @Test
    void secondAppointmentOnTheSameDayIsRefused() {
        LocalDateTime start = day.atTime(9, 0);
        stubBookingUpToSlotCheck();
        when(appointmentRepository.findDoctorAppointmentsOverlapping(DOCTOR_ID, start, start.plusMinutes(30)))
                .thenReturn(List.of());
        when(appointmentRepository.patientHasOverlapping(PATIENT_ID, start, start.plusMinutes(30))).thenReturn(false);
        when(appointmentRepository.countPatientActiveBetween(PATIENT_ID, day.atStartOfDay(), day.plusDays(1).atStartOfDay()))
                .thenReturn(1L);

        assertThatThrownBy(() -> service.book(elderly, new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start, null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.PATIENT_DAY_LIMIT);
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void thirdUpcomingAppointmentIsRefused() {
        LocalDateTime start = day.atTime(9, 0);
        stubBookingUpToSlotCheck();
        when(appointmentRepository.findDoctorAppointmentsOverlapping(DOCTOR_ID, start, start.plusMinutes(30)))
                .thenReturn(List.of());
        when(appointmentRepository.patientHasOverlapping(PATIENT_ID, start, start.plusMinutes(30))).thenReturn(false);
        when(appointmentRepository.countPatientActiveBetween(PATIENT_ID, day.atStartOfDay(), day.plusDays(1).atStartOfDay()))
                .thenReturn(0L);
        when(appointmentRepository.countPatientUpcoming(eq(PATIENT_ID), any())).thenReturn(2L);

        assertThatThrownBy(() -> service.book(elderly, new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start, null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.PATIENT_UPCOMING_LIMIT);
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void doctorsOfASpecialtyComeEarliestFreeFirst() {
        Doctor later = otherDoctor(2, 4, "Tim mạch");
        Doctor sooner = otherDoctor(3, 5, "Tim mạch");
        Doctor otherSpecialty = otherDoctor(4, 8, "Nội tiết");
        when(doctorRepository.findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus.Active))
                .thenReturn(List.of(later, sooner, otherSpecialty));
        LocalDate first = AppointmentService.firstBookableDay();
        LocalDate last = AppointmentService.lastBookableDay();
        WorkSchedule laterShift = morningShift();
        laterShift.setWorkDate(first.plusDays(2));
        WorkSchedule soonerShift = morningShift();
        soonerShift.setWorkDate(first.plusDays(1)); // tomorrow: today's morning may already be past
        when(workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                4, "Active", first, last)).thenReturn(List.of(laterShift));
        when(workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                5, "Active", first, last)).thenReturn(List.of(soonerShift));
        when(appointmentRepository.findDoctorAppointmentsOverlapping(any(), any(), any())).thenReturn(List.of());

        var result = service.listDoctors(elderly, "tim mạch", null);

        assertThat(result).extracting("doctorId").containsExactly(3, 2);
        assertThat(result.getFirst().nextFreeSlot()).isEqualTo(first.plusDays(1).atTime(7, 0));
    }

    @Test
    void earliestFreeSlotSkipsDaysThePatientAlreadyHasAnAppointment() {
        Doctor doctor = otherDoctor(3, 5, "Nội tiết");
        when(doctorRepository.findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus.Active)).thenReturn(List.of(doctor));
        LocalDate first = AppointmentService.firstBookableDay();
        LocalDate last = AppointmentService.lastBookableDay();
        WorkSchedule busyDay = morningShift();
        busyDay.setWorkDate(first.plusDays(1));
        WorkSchedule freeDay = morningShift();
        freeDay.setWorkDate(first.plusDays(3));
        when(workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                5, "Active", first, last)).thenReturn(List.of(busyDay, freeDay));
        when(appointmentRepository.findDoctorAppointmentsOverlapping(any(), any(), any())).thenReturn(List.of());
        when(patientRepository.findById(PATIENT_ID)).thenReturn(Optional.of(patient));
        when(appointmentRepository.findActiveStartsFrom(PATIENT_ID, first.atStartOfDay()))
                .thenReturn(List.of(first.plusDays(1).atTime(9, 0)));

        var withPatient = service.listDoctors(elderly, null, PATIENT_ID);
        var withoutPatient = service.listDoctors(elderly, null, null);

        assertThat(withPatient.getFirst().nextFreeSlot()).isEqualTo(first.plusDays(3).atTime(7, 0));
        assertThat(withoutPatient.getFirst().nextFreeSlot()).isEqualTo(first.plusDays(1).atTime(7, 0));
    }

    @Test
    void takenSlotIsRefused() {
        LocalDateTime start = day.atTime(8, 0);
        stubBookingUpToSlotCheck();
        when(appointmentRepository.findDoctorAppointmentsOverlapping(DOCTOR_ID, start, start.plusMinutes(30)))
                .thenReturn(List.of(appointmentAt(start)));

        assertThatThrownBy(() -> service.book(elderly, new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start, null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.SLOT_NOT_AVAILABLE);
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void timeOutsideTheSlotGridIsRefused() {
        stubBookingUpToSlotCheck();

        assertThatThrownBy(() -> service.book(elderly,
                new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, day.atTime(7, 15), null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.SLOT_NOT_AVAILABLE);
    }

    @Test
    void patientWithAnotherAppointmentAtThatTimeIsRefused() {
        LocalDateTime start = day.atTime(10, 0);
        stubBookingUpToSlotCheck();
        when(appointmentRepository.findDoctorAppointmentsOverlapping(DOCTOR_ID, start, start.plusMinutes(30)))
                .thenReturn(List.of());
        when(appointmentRepository.patientHasOverlapping(PATIENT_ID, start, start.plusMinutes(30)))
                .thenReturn(true);

        assertThatThrownBy(() -> service.book(elderly, new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start, null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.PATIENT_TIME_CONFLICT);
    }

    @Test
    void familyMemberWithoutAcceptedLinkCannotBook() {
        AuthenticatedUser family = new AuthenticatedUser(9, "Family", UserRole.FAMILY_MEMBER);
        when(patientRepository.findById(PATIENT_ID)).thenReturn(Optional.of(patient));
        when(familyLinkRepository.hasAcceptedFamilyLink(9, PATIENT_ID)).thenReturn(false);

        assertThatThrownBy(() -> service.book(family,
                new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, day.atTime(9, 0), null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);
        verify(doctorRepository, never()).lockById(any());
    }

    private void stubBookingUpToSlotCheck() {
        when(patientRepository.findById(PATIENT_ID)).thenReturn(Optional.of(patient));
        when(patientRepository.lockById(PATIENT_ID)).thenReturn(Optional.of(patient));
        when(doctorRepository.lockById(DOCTOR_ID)).thenReturn(Optional.of(doctor));
        when(workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                DOCTOR_USER_ID, "Active", day, day)).thenReturn(List.of(morningShift()));
    }

    private void stubLimitsNotReached(LocalDateTime start) {
        LocalDate d = start.toLocalDate();
        when(appointmentRepository.countPatientActiveBetween(PATIENT_ID, d.atStartOfDay(), d.plusDays(1).atStartOfDay()))
                .thenReturn(0L);
        when(appointmentRepository.countPatientUpcoming(eq(PATIENT_ID), any())).thenReturn(0L);
    }

    private static Doctor otherDoctor(int doctorId, int userId, String specialty) {
        User user = new User();
        user.setUserId(userId);
        user.setFullName("BS. " + doctorId);
        user.setStatus(UserStatus.Active);
        Doctor d = new Doctor();
        d.setDoctorId(doctorId);
        d.setUser(user);
        d.setSpecialty(specialty);
        d.setRoom("P." + doctorId);
        return d;
    }

    private WorkSchedule morningShift() {
        WorkSchedule shift = new WorkSchedule();
        shift.setWorkDate(day);
        shift.setStartTime(LocalTime.of(7, 0));
        shift.setEndTime(LocalTime.of(11, 30));
        shift.setStatus("Active");
        return shift;
    }

    private Appointment appointmentAt(LocalDateTime start) {
        Appointment appointment = new Appointment();
        appointment.setScheduledStart(start);
        appointment.setScheduledEnd(start.plusMinutes(30));
        appointment.setStatus("Booked");
        return appointment;
    }
}
