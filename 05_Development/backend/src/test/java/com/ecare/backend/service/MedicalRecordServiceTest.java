package com.ecare.backend.service;

import com.ecare.backend.dto.medicalrecord.ChronicConditionResponse;
import com.ecare.backend.dto.medicalrecord.CreateChronicConditionRequest;
import com.ecare.backend.dto.medicalrecord.MedicalRecordResponse;
import com.ecare.backend.dto.medicalrecord.UpdateChronicConditionRequest;
import com.ecare.backend.dto.medicalrecord.UpdateMedicalRecordRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.ChronicCondition;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.FamilyMember;
import com.ecare.backend.entity.MedicalRecord;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.ChronicConditionRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.MedicalRecordRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MedicalRecordServiceTest {

    @Mock
    private MedicalRecordRepository medicalRecordRepository;
    @Mock
    private ChronicConditionRepository chronicConditionRepository;
    @Mock
    private PatientRepository patientRepository;
    @Mock
    private DoctorRepository doctorRepository;
    @Mock
    private FamilyLinkRepository familyLinkRepository;
    @Mock
    private AppointmentRepository appointmentRepository;
    @Mock
    private AuditLogService auditLogService;
    @Mock
    private VitalReadingRepository vitalReadingRepository;

    private MedicalRecordService medicalRecordService;

    @BeforeEach
    void setUp() {
        PatientAccessService accessService = new PatientAccessService(
                patientRepository, doctorRepository, familyLinkRepository, appointmentRepository);
        medicalRecordService = new MedicalRecordService(
                medicalRecordRepository, chronicConditionRepository, accessService,
                appointmentRepository, auditLogService, vitalReadingRepository, familyLinkRepository);
    }

    @Test
    void responsibleDoctorUpdatesMedicalRecordAndRecordsAudit() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(medicalRecordRepository.findByPatientPatientId(1)).thenReturn(Optional.empty());
        when(medicalRecordRepository.save(any(MedicalRecord.class))).thenAnswer(inv -> {
            MedicalRecord r = inv.getArgument(0);
            r.setMedicalRecordId(50);
            return r;
        });
        when(chronicConditionRepository.findByMedicalRecordMedicalRecordId(50)).thenReturn(List.of());
        when(appointmentRepository.findRecentAppointments(1)).thenReturn(List.of());

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        UpdateMedicalRecordRequest req = new UpdateMedicalRecordRequest(
                "O+", "Penicillin", "Hypertension", new BigDecimal("165.00"), new BigDecimal("62.50"));

        MedicalRecordResponse res = medicalRecordService.updateMedicalRecord(doctor, 1, req);

        assertThat(res.medicalRecordId()).isEqualTo(50);
        assertThat(res.bloodType()).isEqualTo("O+");
        assertThat(res.updatedBy()).isEqualTo(300);
        verify(auditLogService).record(
                eq(300), eq("UPDATE_MEDICAL_RECORD"), eq("MedicalRecord"), eq(50L), org.mockito.ArgumentMatchers.<Integer>any(), anyString(), eq("127.0.0.1"));
    }

    @Test
    void nonResponsibleDoctorCannotUpdateMedicalRecord() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));

        CurrentActor otherDoctor = new CurrentActor(301, "Doctor", "127.0.0.1");
        UpdateMedicalRecordRequest req = new UpdateMedicalRecordRequest("A+", null, null, null, null);

        assertThatThrownBy(() -> medicalRecordService.updateMedicalRecord(otherDoctor, 1, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void responsibleDoctorAddsAndResolvesChronicCondition() {
        Patient patient = samplePatient(1, 10);
        MedicalRecord record = MedicalRecord.builder().medicalRecordId(50).patient(patient).build();

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(medicalRecordRepository.findByPatientPatientId(1)).thenReturn(Optional.of(record));
        when(chronicConditionRepository.save(any(ChronicCondition.class))).thenAnswer(inv -> {
            ChronicCondition c = inv.getArgument(0);
            if (c.getConditionId() == null) {
                c.setConditionId(70);
            }
            return c;
        });

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        ChronicConditionResponse created = medicalRecordService.addChronicCondition(
                doctor, 1, new CreateChronicConditionRequest("Diabetes", LocalDate.of(2020, 1, 1), "Moderate", "Type 2"));

        assertThat(created.conditionId()).isEqualTo(70);
        assertThat(created.status()).isEqualTo("Active");

        ChronicCondition existing = ChronicCondition.builder()
                .conditionId(70)
                .medicalRecord(record)
                .conditionName("Diabetes")
                .status("Active")
                .build();
        when(chronicConditionRepository.findById(70)).thenReturn(Optional.of(existing));

        ChronicConditionResponse updated = medicalRecordService.updateChronicCondition(
                doctor, 70, new UpdateChronicConditionRequest("Diabetes", LocalDate.of(2020, 1, 1), "Mild", "Controlled", "Resolved"));

        assertThat(updated.status()).isEqualTo("Resolved");
        verify(auditLogService).record(
                eq(300), eq("UPDATE_CHRONIC_CONDITION"), eq("ChronicCondition"), eq(70L), org.mockito.ArgumentMatchers.<Integer>any(), anyString(), eq("127.0.0.1"));
    }

    @Test
    void updateChronicConditionRejectsInvalidStatus() {
        Patient patient = samplePatient(1, 10);
        MedicalRecord record = MedicalRecord.builder().medicalRecordId(50).patient(patient).build();
        ChronicCondition existing = ChronicCondition.builder().conditionId(70).medicalRecord(record).status("Active").build();

        when(chronicConditionRepository.findById(70)).thenReturn(Optional.of(existing));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        UpdateChronicConditionRequest req = new UpdateChronicConditionRequest("Diabetes", null, null, null, "Archived");

        assertThatThrownBy(() -> medicalRecordService.updateChronicCondition(doctor, 70, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @Test
    void responsibleDoctorAndAcceptedFamilyCanViewMedicalRecordAndLogAudit() {
        Patient patient = samplePatient(1, 10);
        MedicalRecord record = MedicalRecord.builder().medicalRecordId(50).patient(patient).bloodType("O+").build();

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(familyLinkRepository.hasAcceptedFamilyLink(201, 1)).thenReturn(true);
        when(medicalRecordRepository.findByPatientPatientId(1)).thenReturn(Optional.of(record));
        when(chronicConditionRepository.findByMedicalRecordMedicalRecordId(50)).thenReturn(List.of());
        when(appointmentRepository.findRecentAppointments(1)).thenReturn(List.of());

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        CurrentActor family = new CurrentActor(201, "Family Member", "10.0.0.2");

        assertThat(medicalRecordService.getMedicalRecord(doctor, 1).bloodType()).isEqualTo("O+");
        assertThat(medicalRecordService.getMedicalRecord(family, 1).bloodType()).isEqualTo("O+");
        verify(auditLogService).record(
                eq(300), eq("VIEW_MEDICAL_RECORD"), eq("MedicalRecord"), eq(50L), anyString(), eq("127.0.0.1"));
        verify(auditLogService).record(
                eq(201), eq("VIEW_MEDICAL_RECORD"), eq("MedicalRecord"), eq(50L), anyString(), eq("10.0.0.2"));
    }

    @Test
    void doctorSeesLatestVisitBeforeAnyRecordIsSaved() {
        Patient patient = samplePatient(1, 10);
        User doctorUser = new User();
        doctorUser.setFullName("Lê Hoàng Nam");
        Doctor examiner = new Doctor();
        examiner.setDoctorId(10);
        examiner.setUser(doctorUser);
        Appointment visit = new Appointment();
        visit.setAppointmentId(44);
        visit.setDoctor(examiner);
        visit.setScheduledStart(LocalDateTime.of(2026, 12, 16, 16, 0));
        visit.setCheckInTime(LocalDateTime.of(2026, 12, 16, 13, 15, 57));
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(medicalRecordRepository.findByPatientPatientId(1)).thenReturn(Optional.empty());
        when(appointmentRepository.findRecentAppointments(1)).thenReturn(List.of());
        when(appointmentRepository.findLatestCompletedForPatient(1)).thenReturn(Optional.of(visit));

        MedicalRecordResponse response = medicalRecordService.getMedicalRecord(new CurrentActor(300, "Doctor", "127.0.0.1"), 1);

        assertThat(response.medicalRecordId()).isNull();
        assertThat(response.chronicConditions()).isEmpty();
        assertThat(response.latestCompletedVisit().checkInTime()).isEqualTo(LocalDateTime.of(2026, 12, 16, 13, 15, 57));
        verify(auditLogService).record(
                eq(300), eq("VIEW_MEDICAL_RECORD"), eq("Patient"), eq(1L), anyString(), eq("127.0.0.1"));
    }

    @Test
    void selectedVisitVitalsStayPatientScopedAndPartial() {
        Patient patient = samplePatient(1, 10);
        prepareVisit(patient);
        VitalReading reading = new VitalReading();
        reading.setPatient(patient);
        reading.setAppointmentId(44);
        reading.setSystolicBp(125);
        reading.setDiastolicBp(80);
        reading.setTemperature(new BigDecimal("36.5"));
        reading.setMeasuredAt(LocalDateTime.of(2026, 12, 16, 9, 25));
        when(vitalReadingRepository.findFirstByAppointmentIdOrderByIdDesc(44)).thenReturn(Optional.of(reading));

        var response = medicalRecordService.getMedicalRecord(new CurrentActor(300, "Doctor", "127.0.0.1"), 1);

        assertThat(response.latestCompletedVisit()).extracting("vitals")
                .extracting("heartRate", "systolicBp", "diastolicBp", "temperature", "spo2")
                .containsExactly(null, 125, 80, new BigDecimal("36.5"), null);
    }

    @Test
    void selectedVisitRejectsAnotherPatientsReading() {
        prepareVisit(samplePatient(1, 10));
        VitalReading reading = new VitalReading();
        reading.setPatient(samplePatient(2, 10));
        reading.setAppointmentId(44);
        reading.setHeartRate(155);
        when(vitalReadingRepository.findFirstByAppointmentIdOrderByIdDesc(44)).thenReturn(Optional.of(reading));

        var response = medicalRecordService.getMedicalRecord(new CurrentActor(300, "Doctor", "127.0.0.1"), 1);

        assertThat(response.latestCompletedVisit()).extracting("vitals").isNull();
    }

    @Test
    void missingVisitReadingDoesNotBorrowWatchMeasurements() {
        prepareVisit(samplePatient(1, 10));

        var response = medicalRecordService.getMedicalRecord(new CurrentActor(300, "Doctor", "127.0.0.1"), 1);

        assertThat(response.latestCompletedVisit()).extracting("vitals").isNull();
        verify(vitalReadingRepository, org.mockito.Mockito.never()).findLatestWatchForPatient(any(), any());
    }

    private void prepareVisit(Patient patient) {
        User doctorUser = new User(); doctorUser.setFullName("Test Doctor");
        Doctor examiner = new Doctor(); examiner.setDoctorId(10); examiner.setUser(doctorUser);
        Appointment visit = new Appointment(); visit.setAppointmentId(44); visit.setDoctor(examiner);
        visit.setScheduledStart(LocalDateTime.of(2026, 12, 16, 9, 0));
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(medicalRecordRepository.findByPatientPatientId(1)).thenReturn(Optional.empty());
        when(appointmentRepository.findRecentAppointments(1)).thenReturn(List.of());
        when(appointmentRepository.findLatestCompletedForPatient(1)).thenReturn(Optional.of(visit));
    }

    @Test
    void theDoctorWhoExaminesThePatientCanViewTheRecord() {
        Patient patient = samplePatient(1, 10);
        MedicalRecord record = MedicalRecord.builder().medicalRecordId(50).patient(patient).allergies("Penicillin").build();
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));
        when(appointmentRepository.doctorHasVisitWith(99, 1)).thenReturn(true);
        when(medicalRecordRepository.findByPatientPatientId(1)).thenReturn(Optional.of(record));
        when(chronicConditionRepository.findByMedicalRecordMedicalRecordId(50)).thenReturn(List.of());
        when(appointmentRepository.findRecentAppointments(1)).thenReturn(List.of());

        CurrentActor examining = new CurrentActor(301, "Doctor", "127.0.0.1");

        assertThat(medicalRecordService.getMedicalRecord(examining, 1).allergies()).isEqualTo("Penicillin");
    }

    @Test
    void aDoctorWithoutAVisitCannotViewTheRecord() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));
        when(appointmentRepository.doctorHasVisitWith(99, 1)).thenReturn(false);

        assertThatThrownBy(() -> medicalRecordService.getMedicalRecord(new CurrentActor(301, "Doctor", "127.0.0.1"), 1))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void staffAndElderlyAreForbiddenFromViewingMedicalRecord() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));

        CurrentActor staff = new CurrentActor(500, "Staff", "127.0.0.1");
        CurrentActor elderly = new CurrentActor(101, "Elderly", "127.0.0.1");

        assertThatThrownBy(() -> medicalRecordService.getMedicalRecord(staff, 1))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);

        assertThatThrownBy(() -> medicalRecordService.getMedicalRecord(elderly, 1))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void addChronicConditionRejectsDuplicateActiveNameIgnoreCase() {
        Patient patient = samplePatient(1, 10);
        MedicalRecord record = MedicalRecord.builder().medicalRecordId(50).patient(patient).build();
        ChronicCondition existing = ChronicCondition.builder()
                .conditionId(1)
                .medicalRecord(record)
                .conditionName("Tăng huyết áp")
                .status("Active")
                .build();

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(medicalRecordRepository.findByPatientPatientId(1)).thenReturn(Optional.of(record));
        when(chronicConditionRepository.findByMedicalRecordMedicalRecordIdAndStatus(50, "Active"))
                .thenReturn(List.of(existing));

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        assertThatThrownBy(() -> medicalRecordService.addChronicCondition(
                doctor, 1, new CreateChronicConditionRequest("  tăng huyết áp ", null, "Vừa", null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .asString()
                .isEqualTo("DUPLICATE_CHRONIC_CONDITION");
    }

    @Test
    void updateChronicConditionRejectsAnotherActiveConditionWithSameName() {
        Patient patient = samplePatient(1, 10);
        MedicalRecord record = MedicalRecord.builder().medicalRecordId(50).patient(patient).build();
        ChronicCondition edited = ChronicCondition.builder()
                .conditionId(70).medicalRecord(record).conditionName("Diabetes").status("Resolved").build();
        ChronicCondition other = ChronicCondition.builder()
                .conditionId(71).medicalRecord(record).conditionName("Tăng huyết áp").status("Active").build();
        when(chronicConditionRepository.findById(70)).thenReturn(Optional.of(edited));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(chronicConditionRepository.findByMedicalRecordMedicalRecordIdAndStatus(50, "Active"))
                .thenReturn(List.of(other));
        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");

        assertThatThrownBy(() -> medicalRecordService.updateChronicCondition(
                doctor, 70, new UpdateChronicConditionRequest(" tăng huyết áp ", null, null, null, "Active")))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").asString().isEqualTo("DUPLICATE_CHRONIC_CONDITION");

        assertThat(edited.getConditionName()).isEqualTo("Diabetes");
        assertThat(edited.getStatus()).isEqualTo("Resolved");
    }

    @Test
    void responsibleDoctorAndAcceptedFamilyReadWatchVitalsWithoutAMedicalRecord() {
        Patient patient = samplePatient(1, 10);
        VitalReading reading = new VitalReading();
        reading.setPatient(patient);
        reading.setDevice(new com.ecare.backend.entity.Device());
        reading.setHeartRate(78);
        reading.setSpo2(new BigDecimal("96.50"));
        reading.setMeasuredAt(LocalDateTime.of(2026, 12, 3, 8, 25));
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(familyLinkRepository.hasAcceptedFamilyLink(201, 1)).thenReturn(true);
        when(vitalReadingRepository.findLatestWatchForPatient(eq(1), any())).thenReturn(List.of(reading));

        for (CurrentActor actor : List.of(
                new CurrentActor(300, "Doctor", "127.0.0.1"),
                new CurrentActor(201, "Family Member", "127.0.0.1"))) {
            var response = medicalRecordService.getLatestVitals(actor, 1);
            assertThat(response.patientId()).isEqualTo(1);
            assertThat(response.heartRate()).isEqualTo(78);
            assertThat(response.spo2()).isEqualByComparingTo("96.50");
            verify(auditLogService).record(eq(actor.userId()), eq("VIEW_VITAL_READING"),
                    eq("Patient"), eq(1L), anyString(), eq("127.0.0.1"));
        }
        verifyNoInteractions(medicalRecordRepository);
    }

    @Test
    void savedVitalsRejectUnauthorizedActorsBeforeQueryingMeasurements() {
        when(patientRepository.findById(1)).thenReturn(Optional.of(samplePatient(1, 10)));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));

        for (CurrentActor actor : List.of(
                new CurrentActor(301, "Doctor", "127.0.0.1"),
                new CurrentActor(500, "Staff", "127.0.0.1"),
                new CurrentActor(101, "Elderly", "127.0.0.1"),
                new CurrentActor(202, "Family Member", "127.0.0.1"))) {
            assertThatThrownBy(() -> medicalRecordService.getLatestVitals(actor, 1))
                    .isInstanceOf(ApiException.class)
                    .extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);
            assertThatThrownBy(() -> medicalRecordService.getLatestExamVitals(actor, 1))
                    .isInstanceOf(ApiException.class)
                    .extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);
        }
        verifyNoInteractions(vitalReadingRepository, auditLogService);
    }

    @Test
    void savedVitalsForMissingPatientRemainNotFound() {
        when(patientRepository.findById(999)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> medicalRecordService.getLatestVitals(
                new CurrentActor(300, "Doctor", "127.0.0.1"), 999))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.NOT_FOUND);
        verifyNoInteractions(vitalReadingRepository);
    }

    private Patient samplePatient(int id, int doctorId) {
        return Patient.builder()
                .patientId(id)
                .userId(101)
                .responsibleDoctorId(doctorId)
                .patientCode("PT-001")
                .dateOfBirth(LocalDate.of(1950, 5, 10))
                .gender("Male")
                .status("Active")
                .build();
    }

    @Test
    void primaryContactUsesAcceptedPrimaryRelativeWithoutLegacyFallback() {
        Patient patient = samplePatient(1, 10);
        patient.setEmergencyContact("Legacy contact. Điện thoại: 0900000000");
        prepareVisit(patient);
        FamilyLink link = contact("Nguyễn Thị Hà", "Hà Nội", "0900000102");
        when(familyLinkRepository.findAcceptedPrimaryContactsByPatientId(1)).thenReturn(List.of(link));
        var response = medicalRecordService.getMedicalRecord(new CurrentActor(300, "Doctor", "127.0.0.1"), 1);
        assertThat(response.primaryFamilyContact()).extracting("fullName", "address", "phone")
                .containsExactly("Nguyễn Thị Hà", "Hà Nội", "0900000102");
        link.getFamilyMember().setAddress("  ");
        link.getFamilyMember().getUser().setPhone(null);
        response = medicalRecordService.getMedicalRecord(new CurrentActor(300, "Doctor", "127.0.0.1"), 1);
        assertThat(response.primaryFamilyContact()).extracting("fullName", "address", "phone")
                .containsExactly("Nguyễn Thị Hà", null, null);
    }

    @Test
    void ambiguousOrMissingPrimaryLeavesContactEmpty() {
        prepareVisit(samplePatient(1, 10));
        when(familyLinkRepository.findAcceptedPrimaryContactsByPatientId(1)).thenReturn(List.of(),
                List.of(contact("One", "One address", "One phone"), contact("Two", "Two address", "Two phone")));
        var doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        assertThat(medicalRecordService.getMedicalRecord(doctor, 1).primaryFamilyContact()).isNull();
        assertThat(medicalRecordService.getMedicalRecord(doctor, 1).primaryFamilyContact()).isNull();
    }

    @Test
    void familyReaderDoesNotLoadPrimaryContact() {
        when(patientRepository.findById(1)).thenReturn(Optional.of(samplePatient(1, 10)));
        when(familyLinkRepository.hasAcceptedFamilyLink(201, 1)).thenReturn(true);
        var response = medicalRecordService.getMedicalRecord(new CurrentActor(201, "Family Member", "127.0.0.1"), 1);
        assertThat(response.primaryFamilyContact()).isNull();
        verify(familyLinkRepository, org.mockito.Mockito.never()).findAcceptedPrimaryContactsByPatientId(any());
    }

    @Test
    void contactLookupFailureIsNotAnEmptySuccess() {
        when(patientRepository.findById(1)).thenReturn(Optional.of(samplePatient(1, 10)));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(familyLinkRepository.findAcceptedPrimaryContactsByPatientId(1))
                .thenThrow(new org.springframework.dao.DataAccessResourceFailureException("Test unavailable"));
        assertThatThrownBy(() -> medicalRecordService.getMedicalRecord(new CurrentActor(300, "Doctor", "127.0.0.1"), 1))
                .isInstanceOf(org.springframework.dao.DataAccessResourceFailureException.class);
        verifyNoInteractions(auditLogService);
    }

    @Test
    void contactLookupFailureDoesNotSaveOrAuditHistoryUpdate() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        MedicalRecord saved = MedicalRecord.builder().medicalRecordId(50).patient(patient).build();
        org.mockito.Mockito.lenient().when(medicalRecordRepository.findByPatientPatientId(1)).thenReturn(Optional.of(saved));
        org.mockito.Mockito.lenient().when(medicalRecordRepository.save(any(MedicalRecord.class))).thenAnswer(inv -> inv.getArgument(0));
        when(familyLinkRepository.findAcceptedPrimaryContactsByPatientId(1))
                .thenThrow(new org.springframework.dao.DataAccessResourceFailureException("Test unavailable"));
        assertThatThrownBy(() -> medicalRecordService.updateMedicalRecord(new CurrentActor(300, "Doctor", "127.0.0.1"), 1,
                new UpdateMedicalRecordRequest(null, "New allergy", null, null, null)))
                .isInstanceOf(org.springframework.dao.DataAccessResourceFailureException.class);
        verifyNoInteractions(auditLogService);
        verify(medicalRecordRepository, org.mockito.Mockito.never()).save(any());
    }

    private FamilyLink contact(String name, String address, String phone) {
        User user = new User(); user.setFullName(name); user.setPhone(phone);
        FamilyMember family = new FamilyMember(); family.setUser(user); family.setAddress(address);
        FamilyLink link = new FamilyLink(); link.setFamilyMember(family); link.setStatus("Accepted"); link.setPrimaryContact(true);
        return link;
    }
}
