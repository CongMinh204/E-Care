package com.ecare.backend.service;

import com.ecare.backend.dto.appointment.DoctorAppointmentDetailResponse;
import com.ecare.backend.dto.appointment.ExamVitals;
import com.ecare.backend.dto.appointment.SaveCareNoteRequest;
import com.ecare.backend.dto.appointment.SaveExamRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.MedicalRecordRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.math.BigDecimal;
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
    @Mock private VitalReadingRepository vitalReadingRepository;
    @Mock private AuditLogService auditLogService;
    @Mock private PrescriptionService prescriptionService;
    @Mock private MedicalRecordRepository medicalRecordRepository;

    private DoctorAppointmentService service;
    private Appointment appointment;
    private final AuthenticatedUser doctorUser = new AuthenticatedUser(DOCTOR_USER_ID, "BS", UserRole.DOCTOR);

    @BeforeEach
    void setUp() {
        service = new DoctorAppointmentService(appointmentRepository, doctorRepository, userRepository,
                vitalReadingRepository, auditLogService, prescriptionService, medicalRecordRepository);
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
        patient.setStatus("Inactive");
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

    private static SaveExamRequest exam(String diagnosis, String conclusion, ExamVitals vitals, boolean complete) {
        return new SaveExamRequest(" Đau đầu 3 ngày ", vitals, "Tim đều", diagnosis, conclusion,
                " Ăn nhạt ", null, complete ? Boolean.FALSE : null, complete, null);
    }

    private void checkInAndCallIn() {
        appointment.setCheckInTime(LocalDateTime.of(2026, 12, 14, 9, 5));
        appointment.setExamStartedAt(LocalDateTime.of(2026, 12, 14, 9, 35));
    }

    @Test
    void callingInStartsTheExamOnce() {
        appointment.setCheckInTime(LocalDateTime.of(2026, 12, 14, 9, 5));

        DoctorAppointmentDetailResponse result = service.startExam(doctorUser, APPOINTMENT_ID, null);
        LocalDateTime started = result.examStartedAt();
        service.startExam(doctorUser, APPOINTMENT_ID, null);

        assertThat(started).isNotNull();
        assertThat(appointment.getExamStartedAt()).isEqualTo(started);
        verify(auditLogService).record(eq(DOCTOR_USER_ID), eq("START_EXAM"), eq("Appointment"), eq(50L), any(),
                any());
    }

    @Test
    void patientNotPresentGoesBackToTheEndOfTheQueue() {
        checkInAndCallIn();
        appointment.setQueueNumber(2);
        when(appointmentRepository.maxQueueNumber(eq(DOCTOR_ID), any(), any())).thenReturn(5);

        DoctorAppointmentDetailResponse result = service.patientNotPresent(doctorUser, APPOINTMENT_ID, "1.1.1.1");

        assertThat(appointment.getExamStartedAt()).isNull();
        assertThat(appointment.getQueueNumber()).isEqualTo(6);
        assertThat(result.examStartedAt()).isNull();
        verify(doctorRepository).lockById(DOCTOR_ID);
        verify(auditLogService).record(eq(DOCTOR_USER_ID), eq("PATIENT_NOT_PRESENT"), eq("Appointment"), eq(50L),
                any(), eq("1.1.1.1"));
    }

    @Test
    void patientNotPresentNeedsTheCallIn() {
        appointment.setCheckInTime(LocalDateTime.of(2026, 12, 14, 9, 5));

        assertThatThrownBy(() -> service.patientNotPresent(doctorUser, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.EXAM_NOT_STARTED);
    }

    @Test
    void callingInNeedsCheckIn() {
        assertThatThrownBy(() -> service.startExam(doctorUser, APPOINTMENT_ID, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.NOT_CHECKED_IN);
    }

    @Test
    void examNeedsTheCallIn() {
        appointment.setCheckInTime(LocalDateTime.of(2026, 12, 14, 9, 5));

        assertThatThrownBy(() -> service.saveExam(doctorUser, APPOINTMENT_ID, exam("THA", "Ổn", null, false), null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.EXAM_NOT_STARTED);
    }

    @Test
    void aDraftKeepsTheAppointmentBooked() {
        checkInAndCallIn();

        DoctorAppointmentDetailResponse result = service.saveExam(doctorUser, APPOINTMENT_ID,
                exam("  ", null, null, false), "1.1.1.1");

        assertThat(result.status()).isEqualTo("Booked");
        assertThat(result.symptoms()).isEqualTo("Đau đầu 3 ngày");
        assertThat(result.diagnosis()).isNull();
        assertThat(result.advice()).isEqualTo("Ăn nhạt");
        verify(auditLogService).recordInTransaction(eq(DOCTOR_USER_ID), eq("SAVE_EXAM_DRAFT"), eq("Appointment"), eq(50L), any(),
                eq("1.1.1.1"));
    }

    @Test
    void aDraftLeavesThePatientInactive() {
        checkInAndCallIn();

        service.saveExam(doctorUser, APPOINTMENT_ID, exam("THA", "Ổn", null, false), "1.1.1.1");

        assertThat(appointment.getPatient().getStatus()).isEqualTo("Inactive");
        verify(auditLogService, never()).recordInTransaction(any(), eq("PATIENT_ACTIVATED"), any(), any(), any(),
                any());
    }

    @Test
    void theFirstCompletedVisitActivatesThePatientOnce() {
        checkInAndCallIn();

        service.saveExam(doctorUser, APPOINTMENT_ID, exam("THA", "Ổn", null, true), "1.1.1.1");

        assertThat(appointment.getPatient().getStatus()).isEqualTo("Active");
        verify(auditLogService).recordInTransaction(eq(DOCTOR_USER_ID), eq("PATIENT_ACTIVATED"), eq("Patient"),
                eq(7L), any(), eq("1.1.1.1"));
    }

    @Test
    void anActivePatientIsNotActivatedAgain() {
        checkInAndCallIn();
        appointment.getPatient().setStatus("Active");

        service.saveExam(doctorUser, APPOINTMENT_ID, exam("THA", "Ổn", null, true), "1.1.1.1");

        verify(auditLogService, never()).recordInTransaction(any(), eq("PATIENT_ACTIVATED"), any(), any(), any(),
                any());
    }

    @Test
    void completingNeedsDiagnosisAndConclusion() {
        checkInAndCallIn();

        assertThatThrownBy(() -> service.saveExam(doctorUser, APPOINTMENT_ID, exam("THA", " ", null, true), null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.EXAM_INCOMPLETE);
        assertThat(appointment.getStatus()).isEqualTo("Booked");
        assertThat(appointment.getPatient().getStatus()).isEqualTo("Inactive");
    }

    @Test
    void completingNeedsTheReexamChoice() {
        checkInAndCallIn();
        SaveExamRequest noChoice = new SaveExamRequest(null, null, null, "THA", "Theo dõi", null, null, null, true,
                null);

        assertThatThrownBy(() -> service.saveExam(doctorUser, APPOINTMENT_ID, noChoice, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.REEXAM_CHOICE_REQUIRED);
        assertThat(appointment.getStatus()).isEqualTo("Booked");
    }

    @Test
    void aReexamNeedsADate() {
        checkInAndCallIn();
        SaveExamRequest noDate = new SaveExamRequest(null, null, null, "THA", "Theo dõi", null, null, true, true,
                null);

        assertThatThrownBy(() -> service.saveExam(doctorUser, APPOINTMENT_ID, noDate, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.REEXAM_DATE_REQUIRED);
    }

    @Test
    void completingWithAReexamKeepsTheDateAndNoReexamClearsIt() {
        checkInAndCallIn();
        LocalDate date = LocalDate.of(2027, 1, 14);
        service.saveExam(doctorUser, APPOINTMENT_ID,
                new SaveExamRequest(null, null, null, "THA", "Theo dõi", null, date, true, false, null), null);
        assertThat(appointment.getSuggestedReexamDate()).isEqualTo(date);

        service.saveExam(doctorUser, APPOINTMENT_ID,
                new SaveExamRequest(null, null, null, "THA", "Theo dõi", null, date, false, true, null), null);
        assertThat(appointment.getSuggestedReexamDate()).isNull();
        assertThat(appointment.getStatus()).isEqualTo("Completed");
    }

    @Test
    void completingCreatesThePrescriptionOfTheVisit() {
        checkInAndCallIn();
        List<PrescriptionItemRequest> medicines = List.of(PrescriptionItemRequest.builder()
                .medicineName("Amlodipin").dosage("5").unit("mg").frequencyPerDay(1).scheduleTimes("08:00")
                .durationDays(30).build());
        SaveExamRequest request = new SaveExamRequest(null, null, null, "THA", "Theo dõi", null, null, false, true,
                medicines);

        service.saveExam(doctorUser, APPOINTMENT_ID, request, "1.1.1.1");

        verify(prescriptionService).createForVisit(DOCTOR_USER_ID, "1.1.1.1", appointment, "THA", medicines);
        assertThat(appointment.getStatus()).isEqualTo("Completed");
    }

    @Test
    void aDraftDoesNotCreateThePrescription() {
        checkInAndCallIn();
        List<PrescriptionItemRequest> medicines = List.of(PrescriptionItemRequest.builder()
                .medicineName("Amlodipin").dosage("5").unit("mg").frequencyPerDay(1).scheduleTimes("08:00")
                .durationDays(30).build());

        service.saveExam(doctorUser, APPOINTMENT_ID,
                new SaveExamRequest(null, null, null, "THA", null, null, null, null, false, medicines), null);

        verify(prescriptionService, never()).createForVisit(any(), any(), any(), any(), any());
        assertThat(appointment.getStatus()).isEqualTo("Booked");
    }

    @Test
    void completingSavesTheNoteAndTheVitals() {
        checkInAndCallIn();
        ExamVitals vitals = new ExamVitals(88, 150, 95, new BigDecimal("36.8"), null);

        DoctorAppointmentDetailResponse result = service.saveExam(doctorUser, APPOINTMENT_ID,
                exam(" Tăng huyết áp độ 1 ", "Theo dõi huyết áp", vitals, true), "1.1.1.1");

        assertThat(result.status()).isEqualTo("Completed");
        assertThat(result.diagnosis()).isEqualTo("Tăng huyết áp độ 1");
        assertThat(result.patientName()).isEqualTo("Nguyễn Văn A");
        ArgumentCaptor<VitalReading> saved = ArgumentCaptor.forClass(VitalReading.class);
        verify(vitalReadingRepository).save(saved.capture());
        assertThat(saved.getValue().getAppointmentId()).isEqualTo(APPOINTMENT_ID);
        assertThat(saved.getValue().getSystolicBp()).isEqualTo(150);
        assertThat(saved.getValue().getIsSimulated()).isFalse();
        verify(auditLogService).recordInTransaction(eq(DOCTOR_USER_ID), eq("RECORD_APPOINTMENT_RESULT"), eq("Appointment"),
                eq(50L), any(), eq("1.1.1.1"));
    }

    @Test
    void emptyVitalsRemoveTheReadingOfTheVisit() {
        checkInAndCallIn();
        VitalReading old = new VitalReading();
        when(vitalReadingRepository.findFirstByAppointmentIdOrderByIdDesc(APPOINTMENT_ID)).thenReturn(Optional.of(old));

        service.saveExam(doctorUser, APPOINTMENT_ID,
                exam(null, null, new ExamVitals(null, null, null, null, null), false), null);

        verify(vitalReadingRepository).delete(old);
        verify(vitalReadingRepository, never()).save(any());
    }

    @Test
    void examRefusesACompletedAppointment() {
        checkInAndCallIn();
        appointment.setStatus("Completed");

        assertThatThrownBy(() -> service.saveExam(doctorUser, APPOINTMENT_ID, exam("x", "y", null, true), null))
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
    void aDoctorWhoTreatsThePatientSeesAnotherDoctorsResultReadOnly() {
        when(doctorRepository.findDoctorIdByUserId(DOCTOR_USER_ID)).thenReturn(Optional.of(99));
        when(appointmentRepository.doctorHasVisitWith(99, 7)).thenReturn(true);
        appointment.setStatus("Completed");
        appointment.setDiagnosis("Tăng huyết áp");

        DoctorAppointmentDetailResponse result = service.detail(doctorUser, APPOINTMENT_ID, "1.1.1.1");

        assertThat(result.ownVisit()).isFalse();
        assertThat(result.diagnosis()).isEqualTo("Tăng huyết áp");
        assertThat(result.doctorName()).isEqualTo("BS. Test");
        verify(auditLogService).record(eq(DOCTOR_USER_ID), eq("VIEW_APPOINTMENT"), eq("Appointment"), eq(50L), any(),
                eq("1.1.1.1"));
    }

    @Test
    void anotherDoctorsDraftIsNotShown() {
        when(doctorRepository.findDoctorIdByUserId(DOCTOR_USER_ID)).thenReturn(Optional.of(99));
        when(appointmentRepository.doctorHasVisitWith(99, 7)).thenReturn(true);
        appointment.setDiagnosis("Nháp");

        DoctorAppointmentDetailResponse result = service.detail(doctorUser, APPOINTMENT_ID, null);

        assertThat(result.ownVisit()).isFalse();
        assertThat(result.diagnosis()).isNull();
    }

    @Test
    void anotherDoctorsVisitCannotBeChanged() {
        when(doctorRepository.findDoctorIdByUserId(DOCTOR_USER_ID)).thenReturn(Optional.of(99));
        when(appointmentRepository.doctorHasVisitWith(99, 7)).thenReturn(true);

        assertThatThrownBy(() -> service.saveExam(doctorUser, APPOINTMENT_ID, exam("x", "y", null, false), null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_FOUND);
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
