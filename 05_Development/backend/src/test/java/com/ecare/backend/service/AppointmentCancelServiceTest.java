package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.AppointmentResponse;
import com.ecare.backend.dto.appointment.AppointmentRow;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.LocalDateTime;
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
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AppointmentCancelServiceTest {

    private static final int APPOINTMENT_ID = 60;

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private FamilyLinkRepository familyLinkRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private AuditLogService auditLogService;

    private AppointmentCancelService service;
    private Appointment appointment;
    private User doctorUser;
    private final AuthenticatedUser elderly = new AuthenticatedUser(6, "Elderly", UserRole.ELDERLY);
    private final AuthenticatedUser family = new AuthenticatedUser(7, "Family", UserRole.FAMILY_MEMBER);
    private final AuthenticatedUser staff = new AuthenticatedUser(2, "Staff", UserRole.STAFF);
    private final LocalDateTime tomorrow = LocalDateTime.now(AppointmentService.CLINIC_ZONE).plusDays(1);

    @BeforeEach
    void setUp() {
        service = new AppointmentCancelService(appointmentRepository, familyLinkRepository, userRepository,
                notificationRepository, auditLogService);
        doctorUser = new User();
        doctorUser.setUserId(3);
        doctorUser.setFullName("Trần Minh Quân");
        Doctor doctor = new Doctor();
        doctor.setDoctorId(1);
        doctor.setUser(doctorUser);
        User patientUser = new User();
        patientUser.setUserId(6);
        patientUser.setFullName("Nguyễn Thị Lan");
        Patient patient = new Patient();
        patient.setPatientId(1);
        patient.setUserId(6);
        patient.setPatientCode("BN-0001");
        appointment = new Appointment();
        appointment.setAppointmentId(APPOINTMENT_ID);
        appointment.setDoctor(doctor);
        appointment.setPatient(patient);
        appointment.setScheduledStart(tomorrow);
        appointment.setScheduledEnd(tomorrow.plusMinutes(30));
        appointment.setStatus("Booked");
        when(appointmentRepository.findWithPeople(APPOINTMENT_ID)).thenReturn(Optional.of(appointment));
        when(appointmentRepository.markCancelled(APPOINTMENT_ID)).thenReturn(1);
        when(userRepository.findById(6)).thenReturn(Optional.of(patientUser));
    }

    @Test
    void elderlyCancelsOwnAppointmentAndTheDoctorIsNotified() {
        AppointmentResponse result = service.cancelByPatient(elderly, APPOINTMENT_ID, "1.1.1.1");

        assertThat(result.status()).isEqualTo("Cancelled");
        ArgumentCaptor<Notification> sent = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(sent.capture());
        assertThat(sent.getValue().getRecipientUser()).isSameAs(doctorUser);
        assertThat(sent.getValue().getContent()).contains("Nguyễn Thị Lan", "BN-0001");
        verify(auditLogService).record(eq(6), eq("CANCEL_APPOINTMENT"), eq("Appointment"), eq(60L), any(),
                eq("1.1.1.1"));
    }

    @Test
    void linkedFamilyMemberMayCancel() {
        when(familyLinkRepository.hasAcceptedFamilyLink(7, 1)).thenReturn(true);

        assertThat(service.cancelByPatient(family, APPOINTMENT_ID, null).status()).isEqualTo("Cancelled");
    }

    @Test
    void someoneElsesAppointmentIsNotFound() {
        AuthenticatedUser other = new AuthenticatedUser(99, "Other", UserRole.ELDERLY);

        assertThatThrownBy(() -> service.cancelByPatient(other, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_FOUND);
        verify(appointmentRepository, never()).markCancelled(any());
    }

    @Test
    void patientCannotCancelAfterTheStart() {
        appointment.setScheduledStart(LocalDateTime.now(AppointmentService.CLINIC_ZONE).minusMinutes(5));

        assertThatThrownBy(() -> service.cancelByPatient(elderly, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_ALREADY_STARTED);
    }

    @Test
    void patientCannotCancelLessThanTwoHoursBefore() {
        appointment.setScheduledStart(LocalDateTime.now(AppointmentService.CLINIC_ZONE).plusMinutes(90));

        assertThatThrownBy(() -> service.cancelByPatient(elderly, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.CANCEL_TOO_LATE);
        verify(appointmentRepository, never()).markCancelled(any());
    }

    @Test
    void checkedInAppointmentCannotBeCancelled() {
        appointment.setCheckInTime(tomorrow.minusMinutes(10));

        assertThatThrownBy(() -> service.cancelByStaff(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.ALREADY_CHECKED_IN);
    }

    @Test
    void completedAppointmentCannotBeCancelled() {
        appointment.setStatus("Completed");

        assertThatThrownBy(() -> service.cancelByPatient(elderly, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_OPEN);
    }

    @Test
    void checkInOrCancelAMomentEarlierWins() {
        when(appointmentRepository.markCancelled(APPOINTMENT_ID)).thenReturn(0);

        assertThatThrownBy(() -> service.cancelByStaff(staff, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_OPEN);
        verify(notificationRepository, never()).save(any());
    }

    @Test
    void staffCancelsAMissedVisitAndBothSidesAreNotified() {
        appointment.setScheduledStart(LocalDateTime.now(AppointmentService.CLINIC_ZONE).minusHours(3));

        AppointmentRow row = service.cancelByStaff(staff, APPOINTMENT_ID, null);

        assertThat(row.status()).isEqualTo("Cancelled");
        verify(notificationRepository, times(2)).save(any());
    }
}
