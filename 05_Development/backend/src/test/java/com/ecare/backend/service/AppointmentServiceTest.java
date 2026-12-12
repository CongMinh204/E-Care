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
                familyLinkRepository, userRepository, workScheduleRepository);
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

        var response = new AppointmentController(service).bookablePatients(family);
        var payload = JsonMapper.builder().build().valueToTree(response.getBody()).path("payload");
        assertThat(payload.size()).isEqualTo(1);
        assertThat(payload.get(0).path("patientId").asInt()).isEqualTo(PATIENT_ID);
        assertThat(payload.get(0).path("fullName").asString()).isEqualTo("Test Patient");
        assertThat(payload.get(0).path("gender").asString()).isEqualTo("Female");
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
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));

        AppointmentResponse result = service.book(elderly, new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start));

        ArgumentCaptor<Appointment> saved = ArgumentCaptor.forClass(Appointment.class);
        verify(appointmentRepository).save(saved.capture());
        assertThat(saved.getValue().getStatus()).isEqualTo("Booked");
        assertThat(saved.getValue().getScheduledBy()).isEqualTo(ELDERLY_USER_ID);
        assertThat(result.end()).isEqualTo(day.atTime(10, 0));
        assertThat(result.room()).isEqualTo("203");
    }

    @Test
    void takenSlotIsRefused() {
        LocalDateTime start = day.atTime(8, 0);
        stubBookingUpToSlotCheck();
        when(appointmentRepository.findDoctorAppointmentsOverlapping(DOCTOR_ID, start, start.plusMinutes(30)))
                .thenReturn(List.of(appointmentAt(start)));

        assertThatThrownBy(() -> service.book(elderly, new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.SLOT_NOT_AVAILABLE);
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void timeOutsideTheSlotGridIsRefused() {
        stubBookingUpToSlotCheck();

        assertThatThrownBy(() -> service.book(elderly,
                new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, day.atTime(7, 15))))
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

        assertThatThrownBy(() -> service.book(elderly, new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, start)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.PATIENT_TIME_CONFLICT);
    }

    @Test
    void familyMemberWithoutAcceptedLinkCannotBook() {
        AuthenticatedUser family = new AuthenticatedUser(9, "Family", UserRole.FAMILY_MEMBER);
        when(patientRepository.findById(PATIENT_ID)).thenReturn(Optional.of(patient));
        when(familyLinkRepository.hasAcceptedFamilyLink(9, PATIENT_ID)).thenReturn(false);

        assertThatThrownBy(() -> service.book(family,
                new CreateAppointmentRequest(PATIENT_ID, DOCTOR_ID, day.atTime(9, 0))))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);
        verify(doctorRepository, never()).lockById(any());
    }

    private void stubBookingUpToSlotCheck() {
        when(patientRepository.findById(PATIENT_ID)).thenReturn(Optional.of(patient));
        when(doctorRepository.lockById(DOCTOR_ID)).thenReturn(Optional.of(doctor));
        when(workScheduleRepository.findAllByUser_UserIdAndStatusAndWorkDateBetweenOrderByWorkDateAscStartTimeAsc(
                DOCTOR_USER_ID, "Active", day, day)).thenReturn(List.of(morningShift()));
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
