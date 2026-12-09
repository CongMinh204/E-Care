package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.DoctorAppointmentDetailResponse;
import com.ecare.backend.dto.appointment.RecordResultRequest;
import com.ecare.backend.dto.appointment.SaveCareNoteRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class DoctorAppointmentServiceTest {

    private static final int DOCTOR_ID = 1;
    private static final int DOCTOR_USER_ID = 3;
    private static final int APPOINTMENT_ID = 50;

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private DoctorRepository doctorRepository;
    @Mock private UserRepository userRepository;
    @Mock private AuditLogService auditLogService;

    private DoctorAppointmentService service;
    private Appointment appointment;
    private final AuthenticatedUser doctorUser = new AuthenticatedUser(DOCTOR_USER_ID, "BS", UserRole.DOCTOR);

    @BeforeEach
    void setUp() {
        service = new DoctorAppointmentService(appointmentRepository, doctorRepository, userRepository, auditLogService);
        User du = new User();
        du.setUserId(DOCTOR_USER_ID);
        du.setFullName("BS. Test");
        Doctor doctor = new Doctor();
        doctor.setDoctorId(DOCTOR_ID);
        doctor.setUser(du);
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
        appointment.setScheduledStart(LocalDateTime.of(2026, 12, 14, 9, 30));
        appointment.setScheduledEnd(LocalDateTime.of(2026, 12, 14, 10, 0));
        appointment.setStatus("Booked");
        when(doctorRepository.findDoctorIdByUserId(DOCTOR_USER_ID)).thenReturn(Optional.of(DOCTOR_ID));
        when(appointmentRepository.findWithPeople(APPOINTMENT_ID)).thenReturn(Optional.of(appointment));
        when(userRepository.findById(6)).thenReturn(Optional.of(pu));
    }

    @Test
    void recordResultCompletesACheckedInAppointment() {
        appointment.setCheckInTime(LocalDateTime.of(2026, 12, 14, 9, 5));

        DoctorAppointmentDetailResponse result = service.recordResult(doctorUser, APPOINTMENT_ID,
                new RecordResultRequest("  Huyết áp ổn định ", "Tiếp tục điều trị"), "1.1.1.1");

        assertThat(result.status()).isEqualTo("Completed");
        assertThat(result.findings()).isEqualTo("Huyết áp ổn định");
        assertThat(result.patientName()).isEqualTo("Nguyễn Văn A");
        verify(auditLogService).record(eq(DOCTOR_USER_ID), eq("RECORD_APPOINTMENT_RESULT"), eq("Appointment"),
                eq(50L), any(), eq("1.1.1.1"));
    }

    @Test
    void recordResultNeedsCheckIn() {
        assertThatThrownBy(() -> service.recordResult(doctorUser, APPOINTMENT_ID,
                new RecordResultRequest("x", "y"), null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.NOT_CHECKED_IN);
        assertThat(appointment.getStatus()).isEqualTo("Booked");
    }

    @Test
    void recordResultRefusesACompletedAppointment() {
        appointment.setCheckInTime(LocalDateTime.of(2026, 12, 14, 9, 5));
        appointment.setStatus("Completed");

        assertThatThrownBy(() -> service.recordResult(doctorUser, APPOINTMENT_ID,
                new RecordResultRequest("x", "y"), null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_OPEN);
    }

    @Test
    void anotherDoctorsAppointmentIsNotFound() {
        when(doctorRepository.findDoctorIdByUserId(DOCTOR_USER_ID)).thenReturn(Optional.of(99));

        assertThatThrownBy(() -> service.detail(doctorUser, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_FOUND);
        verify(auditLogService, never()).record(anyInt(), any(), any(), any(), any(), any());
    }

    @Test
    void careNoteOnlyAfterTheResult() {
        assertThatThrownBy(() -> service.saveCareNote(doctorUser, APPOINTMENT_ID,
                new SaveCareNoteRequest("3 tháng một lần", null), null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_COMPLETED);
    }

    @Test
    void careNoteSavesTextAndDate() {
        appointment.setStatus("Completed");

        DoctorAppointmentDetailResponse result = service.saveCareNote(doctorUser, APPOINTMENT_ID,
                new SaveCareNoteRequest("3 tháng một lần", LocalDate.of(2027, 3, 1)), null);

        assertThat(result.frequencyNote()).isEqualTo("3 tháng một lần");
        assertThat(result.suggestedReexamDate()).isEqualTo(LocalDate.of(2027, 3, 1));
    }

    @Test
    void careNoteRejectsAReexamDateBeforeTheVisit() {
        appointment.setStatus("Completed");

        assertThatThrownBy(() -> service.saveCareNote(doctorUser, APPOINTMENT_ID,
                new SaveCareNoteRequest("note", LocalDate.of(2026, 12, 1)), null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.REEXAM_DATE_NOT_AFTER_VISIT);
    }
}
