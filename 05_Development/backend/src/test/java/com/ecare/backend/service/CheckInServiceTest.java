package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.dto.appointment.CheckInListResponse;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.AppointmentRepository.VisitStage;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CheckInServiceTest {

    private static final int APPOINTMENT_ID = 50;

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private DoctorRepository doctorRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private AuditLogService auditLogService;

    private CheckInService service;
    private Appointment appointment;
    private User doctorUser;
    private final AuthenticatedUser staff = new AuthenticatedUser(5, "Staff", UserRole.STAFF);
    private final LocalDate today = LocalDate.now(AppointmentService.CLINIC_ZONE);
    // The appointment starts now, so check-in is open whenever the test runs.
    private final LocalDateTime start = LocalDateTime.now(AppointmentService.CLINIC_ZONE).withSecond(0).withNano(0);

    @BeforeEach
    void setUp() {
        service = new CheckInService(appointmentRepository, doctorRepository, userRepository, notificationRepository, auditLogService);
        doctorUser = new User();
        doctorUser.setUserId(3);
        doctorUser.setFullName("BS. Test");
        Doctor doctor = new Doctor();
        doctor.setDoctorId(1);
        doctor.setUser(doctorUser);
        User pu = new User();
        pu.setUserId(6);
        pu.setFullName("Nguyễn Văn A");
        pu.setPhone("0900000001");
        Patient patient = new Patient();
        patient.setPatientId(7);
        patient.setUserId(6);
        patient.setPatientCode("BN-0007");
        appointment = new Appointment();
        appointment.setAppointmentId(APPOINTMENT_ID);
        appointment.setDoctor(doctor);
        appointment.setPatient(patient);
        appointment.setScheduledStart(start);
        appointment.setScheduledEnd(start.plusMinutes(30));
        appointment.setStatus("Booked");
        when(appointmentRepository.findWithPeople(APPOINTMENT_ID)).thenReturn(Optional.of(appointment));
        when(appointmentRepository.markCheckedIn(eq(APPOINTMENT_ID), any(), any())).thenReturn(1);
        when(appointmentRepository.maxQueueNumber(eq(1), any(), any())).thenReturn(4);
        when(userRepository.findById(6)).thenReturn(Optional.of(pu));
    }

    @Test
    void checkInSavesTimeAndNotifiesTheDoctor() {
        AppointmentRow row = service.checkIn(staff, APPOINTMENT_ID, "1.1.1.1");

        assertThat(row.checkInTime()).isNotNull();
        assertThat(row.status()).isEqualTo("Booked");
        // The next number in the doctor's queue of the day; the doctor row is locked first.
        assertThat(row.queueNumber()).isEqualTo(5);
        verify(doctorRepository).lockById(1);
        verify(appointmentRepository).markCheckedIn(eq(APPOINTMENT_ID), any(), eq(5));
        ArgumentCaptor<Notification> sent = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(sent.capture());
        assertThat(sent.getValue().getRecipientUser()).isSameAs(doctorUser);
        assertThat(sent.getValue().getReferenceId()).isEqualTo(50L);
        assertThat(sent.getValue().getContent()).contains("Nguyễn Văn A", "BN-0007",
                start.format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")));
        verify(auditLogService).record(eq(5), eq("CHECK_IN_PATIENT"), eq("Appointment"), eq(50L), any(),
                eq("1.1.1.1"));
    }

    @Test
    void checkInRowCarriesTheResponsibleDoctorOrNone() {
        // No responsible doctor yet: both fields are null.
        AppointmentRow none = service.checkIn(staff, APPOINTMENT_ID, null);
        assertThat(none.responsibleDoctorId()).isNull();
        assertThat(none.responsibleDoctorName()).isNull();

        appointment.getPatient().setResponsibleDoctorId(9);
        when(doctorRepository.findDoctorFullName(9)).thenReturn(Optional.of("BS. Phu trach"));
        AppointmentRow assigned = service.checkIn(staff, APPOINTMENT_ID, null);
        assertThat(assigned.responsibleDoctorId()).isEqualTo(9);
        assertThat(assigned.responsibleDoctorName()).isEqualTo("BS. Phu trach");
    }

    @Test
    void alreadyCheckedInIsRefused() {
        appointment.setCheckInTime(today.atTime(9, 0));

        assertThatThrownBy(() -> service.checkIn(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.ALREADY_CHECKED_IN);
        verify(notificationRepository, never()).save(any());
    }

    @Test
    void aConcurrentCheckInIsRefused() {
        when(appointmentRepository.markCheckedIn(eq(APPOINTMENT_ID), any(), any())).thenReturn(0);

        assertThatThrownBy(() -> service.checkIn(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.ALREADY_CHECKED_IN);
        verify(notificationRepository, never()).save(any());
    }

    @Test
    void onlyTodaysAppointmentsCanBeCheckedIn() {
        appointment.setScheduledStart(today.plusDays(1).atTime(9, 30));

        assertThatThrownBy(() -> service.checkIn(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.CHECK_IN_NOT_TODAY);
    }

    @Test
    void anEarlyPatientCanCheckInAnyTimeOfTheDay() {
        // Stays on today's date even late in the evening.
        LocalDateTime later = start.plusHours(3);
        if (!later.toLocalDate().equals(today)) return;
        appointment.setScheduledStart(later);

        AppointmentRow row = service.checkIn(staff, APPOINTMENT_ID, null);

        assertThat(row.queueNumber()).isEqualTo(5);
    }

    @Test
    void anOnTimePatientGoesBeforeAnEarlyPatientWithALaterAppointment() {
        // B came very early for a later appointment and waits as number 3; this patient is due now.
        LocalDateTime later = start.plusHours(2);
        if (!later.toLocalDate().equals(today)) return;
        Appointment early = waiting(3, later.minusHours(3), later);
        when(appointmentRepository.findWaiting(eq(1), any(), any())).thenReturn(List.of(early));

        AppointmentRow row = service.checkIn(staff, APPOINTMENT_ID, null);

        assertThat(row.queueNumber()).isEqualTo(3);
        verify(appointmentRepository).shiftQueueFrom(eq(1), any(), any(), eq(3));
        verify(appointmentRepository).markCheckedIn(eq(APPOINTMENT_ID), any(), eq(3));
    }

    @Test
    void aPatientDueEarlierWhoCameEarlierStaysAhead() {
        Appointment onTime = waiting(2, start.minusMinutes(20), start.minusMinutes(10));
        when(appointmentRepository.findWaiting(eq(1), any(), any())).thenReturn(List.of(onTime));

        AppointmentRow row = service.checkIn(staff, APPOINTMENT_ID, null);

        assertThat(row.queueNumber()).isEqualTo(5);
        verify(appointmentRepository, never()).shiftQueueFrom(any(), any(), any(), any());
    }

    @Test
    void queueTimeIsTheLaterOfArrivalAndAppointment() {
        LocalDateTime nine = today.atTime(9, 0);
        assertThat(CheckInService.queueTime(nine.minusHours(2), nine)).isEqualTo(nine);
        assertThat(CheckInService.queueTime(nine.plusMinutes(45), nine)).isEqualTo(nine.plusMinutes(45));
    }

    @Test
    void equalQueueTimesKeepArrivalOrder() {
        LocalDateTime nine = today.atTime(9, 0);
        Appointment first = waiting(1, nine.minusMinutes(10), nine);
        assertThat(CheckInService.firstLaterInQueue(List.of(first), nine)).isNull();
        assertThat(CheckInService.firstLaterInQueue(List.of(first), nine.minusMinutes(1))).isEqualTo(1);
    }

    private static Appointment waiting(int queueNumber, LocalDateTime checkIn, LocalDateTime scheduledStart) {
        Appointment a = new Appointment();
        a.setQueueNumber(queueNumber);
        a.setCheckInTime(checkIn);
        a.setScheduledStart(scheduledStart);
        return a;
    }

    @Test
    void noShowNeedsHalfAnHourAfterTheStart() {
        appointment.setScheduledStart(start.minusMinutes(10));

        assertThatThrownBy(() -> service.markNoShow(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.NO_SHOW_TOO_EARLY);
        verify(appointmentRepository, never()).markNoShow(any());
    }

    @Test
    void noShowMarksAnAppointmentNotCheckedIn() {
        appointment.setScheduledStart(start.minusMinutes(31));
        when(appointmentRepository.markNoShow(APPOINTMENT_ID)).thenReturn(1);

        AppointmentRow row = service.markNoShow(staff, APPOINTMENT_ID, "1.1.1.1");

        assertThat(row.status()).isEqualTo("NoShow");
        verify(auditLogService).record(eq(5), eq("MARK_NO_SHOW"), eq("Appointment"), eq(50L), any(),
                eq("1.1.1.1"));
    }

    @Test
    void aCheckedInPatientWhoLeftBeforeTheExamCanBeANoShow() {
        appointment.setScheduledStart(start.minusMinutes(40));
        appointment.setCheckInTime(start.minusMinutes(45));
        appointment.setQueueNumber(4);
        when(appointmentRepository.markNoShow(APPOINTMENT_ID)).thenReturn(1);

        AppointmentRow row = service.markNoShow(staff, APPOINTMENT_ID, null);

        assertThat(row.status()).isEqualTo("NoShow");
        assertThat(row.checkInTime()).isEqualTo(start.minusMinutes(45));
    }

    @Test
    void aPatientInExamIsNotANoShow() {
        appointment.setScheduledStart(start.minusMinutes(40));
        appointment.setCheckInTime(start.minusMinutes(45));
        appointment.setExamStartedAt(start.minusMinutes(5));

        assertThatThrownBy(() -> service.markNoShow(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.PATIENT_IN_EXAM);
        verify(appointmentRepository, never()).markNoShow(any());
    }

    @Test
    void completedAppointmentIsNotOpen() {
        appointment.setStatus("Completed");

        assertThatThrownBy(() -> service.checkIn(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_OPEN);
    }

    @Test
    void listCountsEveryStepOfTheVisit() {
        LocalDateTime t = today.atTime(9, 0);
        List<AppointmentRow> rows = List.of(
                new AppointmentRow(1, t, t, "Completed", t, 1, "BN-1", "A", "0", 1, "D", null, 1, t),
                new AppointmentRow(2, t, t, "Booked", t, 2, "BN-2", "B", "0", 1, "D", null, 2, null),
                new AppointmentRow(3, t, t, "Booked", null, 3, "BN-3", "C", "0", 1, "D", null, null, null),
                new AppointmentRow(4, t, t, "Booked", t, 4, "BN-4", "E", "0", 1, "D", null, 3, t),
                new AppointmentRow(5, t, t, "NoShow", null, 5, "BN-5", "F", "0", 1, "D", null, null, null));
        when(appointmentRepository.findRows(today.atStartOfDay(), today.plusDays(1).atStartOfDay(), null))
                .thenReturn(rows);

        when(appointmentRepository.searchRows(eq(today.atStartOfDay()), eq(today.plusDays(1).atStartOfDay()),
                isNull(), eq("%lan%"), eq("WAITING"), any(Pageable.class)))
                .thenAnswer(inv -> new PageImpl<>(rows.subList(1, 2), inv.getArgument(5), 3));

        CheckInListResponse list = service.list(null, null, VisitStage.WAITING, " Lân ", 0, 1);

        assertThat(list.total()).isEqualTo(5);
        assertThat(list.notArrived()).isEqualTo(1);
        assertThat(list.waiting()).isEqualTo(1);
        assertThat(list.inExam()).isEqualTo(1);
        assertThat(list.completed()).isEqualTo(1);
        assertThat(list.noShow()).isEqualTo(1);
        assertThat(list.items()).hasSize(1);
        assertThat(list.totalItems()).isEqualTo(3);
        assertThat(list.totalPages()).isEqualTo(3);
    }
}
