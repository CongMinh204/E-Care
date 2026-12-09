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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CheckInServiceTest {

    private static final int APPOINTMENT_ID = 50;

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private AuditLogService auditLogService;

    private CheckInService service;
    private Appointment appointment;
    private User doctorUser;
    private final AuthenticatedUser staff = new AuthenticatedUser(5, "Staff", UserRole.STAFF);
    private final LocalDate today = LocalDate.now(AppointmentService.CLINIC_ZONE);

    @BeforeEach
    void setUp() {
        service = new CheckInService(appointmentRepository, userRepository, notificationRepository, auditLogService);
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
        appointment.setScheduledStart(today.atTime(9, 30));
        appointment.setScheduledEnd(today.atTime(10, 0));
        appointment.setStatus("Booked");
        when(appointmentRepository.findWithPeople(APPOINTMENT_ID)).thenReturn(Optional.of(appointment));
        when(appointmentRepository.markCheckedIn(eq(APPOINTMENT_ID), any())).thenReturn(1);
        when(userRepository.findById(6)).thenReturn(Optional.of(pu));
    }

    @Test
    void checkInSavesTimeAndNotifiesTheDoctor() {
        AppointmentRow row = service.checkIn(staff, APPOINTMENT_ID, "1.1.1.1");

        assertThat(row.checkInTime()).isNotNull();
        assertThat(row.status()).isEqualTo("Booked");
        ArgumentCaptor<Notification> sent = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(sent.capture());
        assertThat(sent.getValue().getRecipientUser()).isSameAs(doctorUser);
        assertThat(sent.getValue().getReferenceId()).isEqualTo(50L);
        assertThat(sent.getValue().getContent()).contains("Nguyễn Văn A", "BN-0007", "09:30");
        verify(auditLogService).record(eq(5), eq("CHECK_IN_PATIENT"), eq("Appointment"), eq(50L), any(),
                eq("1.1.1.1"));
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
        when(appointmentRepository.markCheckedIn(eq(APPOINTMENT_ID), any())).thenReturn(0);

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
    void completedAppointmentIsNotOpen() {
        appointment.setStatus("Completed");

        assertThatThrownBy(() -> service.checkIn(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_OPEN);
    }

    @Test
    void listCountsCheckedInAndWaiting() {
        LocalDateTime t = today.atTime(9, 0);
        List<AppointmentRow> rows = List.of(
                new AppointmentRow(1, t, t, "Completed", t, 1, "BN-1", "A", "0", 1, "D"),
                new AppointmentRow(2, t, t, "Booked", t, 2, "BN-2", "B", "0", 1, "D"),
                new AppointmentRow(3, t, t, "Booked", null, 3, "BN-3", "C", "0", 1, "D"));
        when(appointmentRepository.findRows(today.atStartOfDay(), today.plusDays(1).atStartOfDay(), null))
                .thenReturn(rows);

        CheckInListResponse list = service.list(null, null);

        assertThat(list.total()).isEqualTo(3);
        assertThat(list.checkedIn()).isEqualTo(2);
        assertThat(list.waiting()).isEqualTo(1);
    }
}
