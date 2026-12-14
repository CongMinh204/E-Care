package com.ecare.backend.repository;

import com.ecare.backend.dto.medicalrecord.AppointmentSummaryDto;
import com.ecare.backend.dto.careplan.CreateCarePlanRequest;
import com.ecare.backend.dto.careplan.UpdateCarePlanRequest;
import com.ecare.backend.dto.medicalrecord.CreateChronicConditionRequest;
import com.ecare.backend.dto.medicalrecord.UpdateChronicConditionRequest;
import com.ecare.backend.dto.medicalrecord.UpdateMedicalRecordRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.AuditLog;
import com.ecare.backend.entity.CarePlan;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.FamilyMember;
import com.ecare.backend.entity.MedicalRecord;
import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.NursingCareOrder;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.Prescription;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.service.CarePlanService;
import com.ecare.backend.service.AuditLogService;
import com.ecare.backend.service.AuditPatientResolver;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.MedicalRecordService;
import com.ecare.backend.service.PatientAccessService;
import com.ecare.backend.service.PatientService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.transaction.TestTransaction;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

@DataJpaTest(showSql = false, properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:clinical;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PatientAccessService.class, PatientService.class, CarePlanService.class,
        MedicalRecordService.class, AuditLogService.class, AuditPatientResolver.class})
class ClinicalJpaQueriesTest {

    @Autowired private TestEntityManager entityManager;
    @Autowired private DoctorRepository doctorRepository;
    @Autowired private FamilyLinkRepository familyLinkRepository;
    @Autowired private AppointmentRepository appointmentRepository;
    @Autowired private MedicationDoseRepository medicationDoseRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private PatientAccessService patientAccessService;
    @Autowired private PatientService patientService;
    @Autowired private CarePlanService carePlanService;
    @Autowired private MedicalRecordService medicalRecordService;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private PlatformTransactionManager transactionManager;

    @AfterEach
    void removeCommittedAuditEntries() {
        // AuditLogService commits independently of the test transaction.
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transaction.executeWithoutResult(status -> auditLogRepository.deleteAllInBatch());
    }

    @Test
    void doctorQueriesUseUserIdAndReturnDoctorName() {
        user("Unrelated", UserRole.DOCTOR);
        Doctor doctor = doctor("Bác sĩ An");
        entityManager.flush();
        entityManager.clear();

        assertThat(doctorRepository.findDoctorIdByUserId(doctor.getUser().getUserId()))
                .contains(doctor.getDoctorId());
        assertThat(doctorRepository.findDoctorFullName(doctor.getDoctorId())).contains("Bác sĩ An");
        assertThat(doctorRepository.findDoctorIdByUserId(-1)).isEmpty();
        assertThat(doctorRepository.findDoctorFullName(-1)).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({"Accepted,true", "Pending,false", "Rejected,false"})
    void familyAccessRequiresAcceptedLinkForTheExactUserAndPatient(String status, boolean allowed) {
        Patient patient = patient(null, "P001");
        Patient otherPatient = patient(null, "P002");
        FamilyMember family = familyMember("Family");
        FamilyMember otherFamily = familyMember("Other family");
        familyLink(family, patient, status);
        entityManager.flush();
        entityManager.clear();

        assertThat(familyLinkRepository.hasAcceptedFamilyLink(
                family.getUser().getUserId(), patient.getPatientId())).isEqualTo(allowed);
        assertThat(familyLinkRepository.hasAcceptedFamilyLink(
                otherFamily.getUser().getUserId(), patient.getPatientId())).isFalse();
        assertThat(familyLinkRepository.hasAcceptedFamilyLink(
                family.getUser().getUserId(), otherPatient.getPatientId())).isFalse();

        CurrentActor actor = actor(family.getUser(), "Family Member");
        if (allowed) {
            assertThatCode(() -> patientAccessService.requireCanViewPatientProfile(actor, patient))
                    .doesNotThrowAnyException();
        } else {
            assertForbidden(() -> patientAccessService.requireCanViewPatientProfile(actor, patient));
        }
    }

    @Test
    void appointmentProjectionPreservesAllFieldsAndNewestFirstWithoutOtherPatients() {
        Doctor doctor = doctor("Bác sĩ Bình");
        Patient patient = patient(doctor, "P001");
        Patient otherPatient = patient(doctor, "P002");
        Appointment older = appointment(patient, doctor, LocalDateTime.of(2026, 12, 1, 9, 0));
        older.setStatus("Completed");
        older.setCheckInTime(LocalDateTime.of(2026, 12, 1, 8, 25));
        older.setFindings("Stable");
        older.setConclusion("Continue treatment");
        older.setSuggestedReexamDate(LocalDate.of(2027, 1, 1));
        Appointment newer = appointment(patient, doctor, LocalDateTime.of(2026, 12, 8, 9, 0));
        newer.setStatus("Cancelled");
        appointment(otherPatient, doctor, LocalDateTime.of(2026, 12, 9, 9, 0));
        entityManager.flush();
        entityManager.clear();

        assertThat(appointmentRepository.findRecentAppointments(patient.getPatientId())).containsExactly(
                new AppointmentSummaryDto(newer.getAppointmentId(), doctor.getDoctorId(), "Bác sĩ Bình",
                        LocalDateTime.of(2026, 12, 8, 9, 0), LocalDateTime.of(2026, 12, 8, 9, 30),
                        "Cancelled", null, null, null, null),
                new AppointmentSummaryDto(older.getAppointmentId(), doctor.getDoctorId(), "Bác sĩ Bình",
                        LocalDateTime.of(2026, 12, 1, 9, 0), LocalDateTime.of(2026, 12, 1, 9, 30),
                        "Completed", "Stable", "Continue treatment", LocalDate.of(2027, 1, 1),
                        LocalDateTime.of(2026, 12, 1, 8, 25)));
        assertThat(appointmentRepository.findRecentAppointments(-1)).isEmpty();
        assertThat(appointmentRepository.findRecentAppointments(patient.getPatientId()))
                .element(1)
                .extracting(appointment -> appointment.checkInTime())
                .isEqualTo(LocalDateTime.of(2026, 12, 1, 8, 25));
    }

    @Test
    void patientListKeepsDoctorScopeSearchAndNullableUserFields() {
        Doctor doctor = doctor("Doctor");
        Doctor otherDoctor = doctor("Other doctor");
        Patient patient = patient(doctor, "P001");
        Patient otherPatient = patient(otherDoctor, "P002");
        User patientUser = entityManager.find(User.class, patient.getUserId());
        patientUser.setFullName("Nguyễn An");
        patientUser.setEmail(null);
        entityManager.flush();
        entityManager.clear();

        assertThat(userRepository.findAllById(List.of(patient.getUserId(), otherPatient.getUserId())))
                .hasSize(2);
        assertThat(userRepository.findAllById(List.of())).isEmpty();
        var result = patientService.listPatients(actor(doctor.getUser(), "Doctor"), " nguyễn ", "active");
        assertThat(result).singleElement().satisfies(summary -> {
            assertThat(summary.patientId()).isEqualTo(patient.getPatientId());
            assertThat(summary.fullName()).isEqualTo("Nguyễn An");
        });
        var profile = patientService.getPatientProfile(actor(doctor.getUser(), "Doctor"), patient.getPatientId());
        assertThat(profile.responsibleDoctorName()).isEqualTo("Doctor");
        assertThat(profile.email()).isNull();
        assertForbidden(() -> patientService.getPatientProfile(
                actor(otherDoctor.getUser(), "Doctor"), patient.getPatientId()));
    }

    @Test
    void patientPermissionsKeepStaffSelfAndResponsibleDoctorRules() {
        Doctor doctor = doctor("Doctor");
        Doctor otherDoctor = doctor("Other doctor");
        Patient patient = patient(doctor, "P001");
        User elderly = entityManager.find(User.class, patient.getUserId());
        User unrelated = user("Other elderly", UserRole.ELDERLY);
        User staff = user("Staff", UserRole.STAFF);

        assertThatCode(() -> patientAccessService.requireCanViewPatientProfile(actor(staff, "Staff"), patient))
                .doesNotThrowAnyException();
        assertThatCode(() -> patientAccessService.requireCanViewPatientProfile(actor(elderly, "Elderly"), patient))
                .doesNotThrowAnyException();
        assertThat(patientAccessService.requireResponsibleDoctor(actor(doctor.getUser(), "Doctor"), patient))
                .isEqualTo(doctor.getDoctorId());
        assertForbidden(() -> patientAccessService.requireCanViewPatientProfile(actor(unrelated, "Elderly"), patient));
        assertForbidden(() -> patientAccessService.requireResponsibleDoctor(actor(staff, "Staff"), patient));
        assertForbidden(() -> patientAccessService.requireResponsibleDoctor(
                actor(otherDoctor.getUser(), "Doctor"), patient));
        assertForbidden(() -> patientAccessService.requireDoctorId(actor(unrelated, "Doctor")));
    }

    @Test
    void profileWithoutResponsibleDoctorStillReturnsUserDetails() {
        Patient patient = patient(null, "P001");
        User elderly = entityManager.find(User.class, patient.getUserId());

        var profile = patientService.getPatientProfile(actor(elderly, "Elderly"), patient.getPatientId());

        assertThat(profile.fullName()).isEqualTo("Patient P001");
        assertThat(profile.responsibleDoctorId()).isNull();
        assertThat(profile.responsibleDoctorName()).isNull();
    }

    @Test
    void staffListIncludesAllDoctorsPatientsAndKeepsStatusFiltering() {
        User staff = user("Staff", UserRole.STAFF);
        Patient first = patient(doctor("First doctor"), "P001");
        Patient second = patient(doctor("Second doctor"), "P002");
        second.setStatus("Inactive");
        CurrentActor actor = actor(staff, "Staff");

        assertThat(patientService.listPatients(actor, null, null))
                .extracting(summary -> summary.patientId())
                .containsExactlyInAnyOrder(first.getPatientId(), second.getPatientId());
        assertThat(patientService.listPatients(actor, "", " Active "))
                .singleElement().satisfies(summary ->
                        assertThat(summary.patientId()).isEqualTo(first.getPatientId()));
        assertThat(patientService.listPatients(actor, "no matching patient", null)).isEmpty();
        assertForbidden(() -> patientService.listPatients(actor(staff, "Family Member"), null, null));
    }

    @Test
    void patientListIsEmptyWhenThereAreNoPatients() {
        User staff = user("Staff", UserRole.STAFF);

        assertThat(patientService.listPatients(actor(staff, "Staff"), null, null)).isEmpty();
    }

    @Test
    void multipleAcceptedLinksStillGrantAccess() {
        FamilyMember family = familyMember("Family");
        Patient patient = patient(null, "P001");
        familyLink(family, patient, "Accepted");
        familyLink(family, patient, "Accepted");

        assertThat(familyLinkRepository.hasAcceptedFamilyLink(
                family.getUser().getUserId(), patient.getPatientId())).isTrue();
    }

    @Test
    void carePlanAndMedicalRecordServicesReadDoctorAndAppointmentDataThroughJpa() {
        Doctor doctor = doctor("Doctor");
        Patient patient = patient(doctor, "P001");
        entityManager.persist(CarePlan.builder().patient(patient).doctorId(doctor.getDoctorId())
                .startDate(LocalDate.of(2026, 12, 1)).status("Active").build());
        entityManager.persist(MedicalRecord.builder().patient(patient).bloodType("O+").build());
        Appointment appointment = appointment(patient, doctor, LocalDateTime.of(2026, 12, 8, 9, 0));
        entityManager.flush();
        entityManager.clear();
        CurrentActor actor = actor(doctor.getUser(), "Doctor");

        assertThat(carePlanService.listCarePlans(actor, patient.getPatientId()))
                .singleElement().satisfies(plan -> assertThat(plan.doctorName()).isEqualTo("Doctor"));
        var record = medicalRecordService.getMedicalRecord(actor, patient.getPatientId());
        assertThat(record.bloodType()).isEqualTo("O+");
        assertThat(record.appointments()).singleElement()
                .satisfies(summary -> assertThat(summary.appointmentId()).isEqualTo(appointment.getAppointmentId()));
        assertThat(auditLogRepository.findAll())
                .extracting(AuditLog::getActionType, AuditLog::getTargetEntity, AuditLog::getTargetId)
                .containsExactlyInAnyOrder(
                        tuple("VIEW_CARE_PLANS", "Patient", patient.getPatientId().longValue()),
                        tuple("VIEW_MEDICAL_RECORD", "MedicalRecord", record.medicalRecordId().longValue()));
    }

    @Test
    void patientProfileAuditIsSavedWithActorTargetDetailsAndTimestamp() {
        Patient patient = patient(null, "P001");
        User elderly = entityManager.find(User.class, patient.getUserId());
        // The database keeps microseconds only, so compare from the start of the current microsecond.
        LocalDateTime before = LocalDateTime.now().truncatedTo(ChronoUnit.MICROS);

        patientService.getPatientProfile(actor(elderly, "Elderly"), patient.getPatientId());

        assertThat(auditLogRepository.findAll()).singleElement().satisfies(entry -> {
            assertThat(entry.getActorUserId()).isEqualTo(elderly.getUserId());
            assertThat(entry.getActionType()).isEqualTo("VIEW_PATIENT_PROFILE");
            assertThat(entry.getTargetEntity()).isEqualTo("Patient");
            assertThat(entry.getTargetId()).isEqualTo(patient.getPatientId().longValue());
            assertThat(entry.getDetails()).isEqualTo("Viewed patient profile");
            assertThat(entry.getIpAddress()).isEqualTo("127.0.0.1");
            assertThat(entry.getCreatedAt()).isBetween(before, LocalDateTime.now());
        });
    }

    @Test
    void deniedProfileAccessDoesNotRecordSuccessfulView() {
        Patient patient = patient(null, "P001");
        User other = user("Other elderly", UserRole.ELDERLY);

        assertForbidden(() -> patientService.getPatientProfile(actor(other, "Elderly"), patient.getPatientId()));

        assertThat(auditLogRepository.findAll()).isEmpty();
    }

    @Test
    void profileAuditSurvivesCallerTransactionRollback() {
        Patient patient = patient(null, "P001");
        User elderly = entityManager.find(User.class, patient.getUserId());
        patientService.getPatientProfile(actor(elderly, "Elderly"), patient.getPatientId());

        TestTransaction.flagForRollback();
        TestTransaction.end();

        assertThat(auditLogRepository.findAll()).singleElement()
                .satisfies(entry -> assertThat(entry.getActionType()).isEqualTo("VIEW_PATIENT_PROFILE"));
    }

    @Test
    void clinicalWritesSaveAuditEntriesForTheAffectedRecords() {
        Doctor doctor = doctor("Doctor");
        Patient patient = patient(doctor, "P001");
        CurrentActor actor = actor(doctor.getUser(), "Doctor");
        LocalDate start = LocalDate.of(2026, 12, 1);

        var plan = carePlanService.createCarePlan(actor, patient.getPatientId(),
                new CreateCarePlanRequest("Maintain mobility", null, start, null));
        carePlanService.updateCarePlan(actor, plan.carePlanId(),
                new UpdateCarePlanRequest("Improved mobility", null, start, null, "Closed"));
        var record = medicalRecordService.updateMedicalRecord(actor, patient.getPatientId(),
                new UpdateMedicalRecordRequest("O+", null, null, null, null));
        var condition = medicalRecordService.addChronicCondition(actor, patient.getPatientId(),
                new CreateChronicConditionRequest("Hypertension", start, "Mild", null));
        medicalRecordService.updateChronicCondition(actor, condition.conditionId(),
                new UpdateChronicConditionRequest("Hypertension", start, "Mild", null, "Resolved"));

        assertThat(auditLogRepository.findAll())
                .extracting(AuditLog::getActionType, AuditLog::getTargetEntity, AuditLog::getTargetId)
                .containsExactlyInAnyOrder(
                        tuple("CREATE_CARE_PLAN", "CarePlan", plan.carePlanId().longValue()),
                        tuple("UPDATE_CARE_PLAN", "CarePlan", plan.carePlanId().longValue()),
                        tuple("UPDATE_MEDICAL_RECORD", "MedicalRecord", record.medicalRecordId().longValue()),
                        tuple("CREATE_CHRONIC_CONDITION", "ChronicCondition", condition.conditionId().longValue()),
                        tuple("UPDATE_CHRONIC_CONDITION", "ChronicCondition", condition.conditionId().longValue()));
    }

    @Test
    void appointmentKeepsCheckInTimeAndSchedulerIdAfterReload() {
        Doctor doctor = doctor("Bác sĩ An");
        Patient patient = patient(doctor, "P001");
        LocalDateTime start = LocalDateTime.of(2026, 12, 8, 9, 0);
        Appointment appointment = appointment(patient, doctor, start);
        appointment.setScheduledBy(patient.getUserId());
        appointment.setCheckInTime(start.minusMinutes(10));
        appointment.setFindings("Huyết áp ổn định");
        entityManager.flush();
        entityManager.clear();

        Appointment reloaded = entityManager.find(Appointment.class, appointment.getAppointmentId());

        assertThat(reloaded.getScheduledBy()).isEqualTo(patient.getUserId());
        assertThat(reloaded.getCheckInTime()).isEqualTo(LocalDateTime.of(2026, 12, 8, 8, 50));
        assertThat(reloaded.getFindings()).isEqualTo("Huyết áp ổn định");
        assertThat(reloaded.getPatient().getPatientId()).isEqualTo(patient.getPatientId());
        assertThat(reloaded.getDoctor().getDoctorId()).isEqualTo(doctor.getDoctorId());
    }

    @Test
    void medicationDoseKeepsPrescriptionItemAndScalarIdsAfterReload() {
        Doctor doctor = doctor("Bác sĩ An");
        Patient patient = patient(doctor, "P001");
        LocalDateTime start = LocalDateTime.of(2026, 12, 8, 9, 0);
        Appointment appointment = appointment(patient, doctor, start);
        Prescription prescription = entityManager.persist(Prescription.builder()
                .patient(patient)
                .doctorId(doctor.getDoctorId())
                .appointmentId(appointment.getAppointmentId())
                .diagnosis("Tăng huyết áp")
                .startDate(start.toLocalDate())
                .status("Active")
                .build());
        PrescriptionItem item = entityManager.persist(PrescriptionItem.builder()
                .prescription(prescription)
                .medicineName("Thuốc mô phỏng")
                .dosage("1")
                .unit("viên")
                .frequencyPerDay(1)
                .scheduleTimes("09:00")
                .durationDays(7)
                .instructions("Uống sau ăn")
                .build());
        MedicationDose dose = entityManager.persist(MedicationDose.builder()
                .prescriptionItem(item)
                .patient(patient)
                .scheduledAt(start)
                .status("Taken")
                .confirmedAt(start.plusMinutes(5))
                .confirmedBy(patient.getUserId())
                .build());
        entityManager.flush();
        entityManager.clear();

        MedicationDose reloaded = entityManager.find(MedicationDose.class, dose.getDoseId());

        assertThat(reloaded.getPatient().getPatientId()).isEqualTo(patient.getPatientId());
        assertThat(reloaded.getConfirmedBy()).isEqualTo(patient.getUserId());
        assertThat(reloaded.getConfirmedAt()).isEqualTo(LocalDateTime.of(2026, 12, 8, 9, 5));
        assertThat(reloaded.getPrescriptionItem().getItemId()).isEqualTo(item.getItemId());
        assertThat(reloaded.getPrescriptionItem().getMedicineName()).isEqualTo("Thuốc mô phỏng");
        Prescription reloadedPrescription = reloaded.getPrescriptionItem().getPrescription();
        assertThat(reloadedPrescription.getPrescriptionId()).isEqualTo(prescription.getPrescriptionId());
        assertThat(reloadedPrescription.getDoctorId()).isEqualTo(doctor.getDoctorId());
        assertThat(reloadedPrescription.getAppointmentId()).isEqualTo(appointment.getAppointmentId());
        assertThat(reloadedPrescription.getDiagnosis()).isEqualTo("Tăng huyết áp");
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void vitalReadingKeepsOptionalNursingCareOrderAfterReload(boolean linkedToCareOrder) {
        Doctor doctor = doctor("Test Doctor");
        Patient patient = patient(doctor, "P001");
        LocalDateTime measuredAt = LocalDateTime.of(2026, 12, 8, 9, 5);
        NursingCareOrder order = null;
        if (linkedToCareOrder) {
            order = new NursingCareOrder();
            order.setPatient(patient);
            order.setDoctor(doctor);
            order.setOrderTitle("Measure vital signs");
            order.setOrderType("Monitoring");
            order.setScheduledStart(measuredAt.minusMinutes(5));
            order.setScheduledEnd(measuredAt.plusMinutes(25));
            order.setRequiresVitals(true);
            order.setRequiresMedAdmin(false);
            order.setStatus("Open");
            entityManager.persist(order);
        }
        VitalReading reading = new VitalReading();
        reading.setPatient(patient);
        reading.setNursingCareOrder(order);
        reading.setHeartRate(80);
        reading.setIsSimulated(false);
        reading.setMeasuredAt(measuredAt);
        entityManager.persistAndFlush(reading);
        entityManager.clear();

        VitalReading reloaded = entityManager.find(VitalReading.class, reading.getId());

        assertThat(reloaded.getPatient().getPatientId()).isEqualTo(patient.getPatientId());
        assertThat(reloaded.getHeartRate()).isEqualTo(80);
        assertThat(reloaded.getMeasuredAt()).isEqualTo(measuredAt);
        if (linkedToCareOrder) {
            assertThat(reloaded.getNursingCareOrder().getId()).isEqualTo(order.getId());
        } else {
            assertThat(reloaded.getNursingCareOrder()).isNull();
        }
    }

    @Test
    void latestSavedVitalsUseMeasurementTimeThenIdAndNeverAnotherPatient() {
        Doctor doctor = doctor("Vitals Doctor");
        Patient patient = patient(doctor, "V001");
        Patient otherPatient = patient(doctor, "V002");
        LocalDateTime latestTime = LocalDateTime.of(2026, 12, 3, 8, 25);
        savedVitals(patient, latestTime, 80, "97");
        savedVitals(patient, latestTime, 85, "96.50");
        savedVitals(patient, latestTime.minusDays(1), 70, "98");
        savedVitals(otherPatient, latestTime.plusDays(2), 110, "90");
        savedVitals(patient, latestTime.plusDays(3), null, null);
        savedVitals(patient, latestTime.plusDays(4), 0, "0");
        entityManager.flush();
        entityManager.clear();

        var result = medicalRecordService.getLatestVitals(actor(doctor.getUser(), "Doctor"), patient.getPatientId());

        assertThat(result.patientId()).isEqualTo(patient.getPatientId());
        assertThat(result.heartRate()).isEqualTo(85);
        assertThat(result.spo2()).isEqualByComparingTo("96.50");
        assertThat(result.measuredAt()).isEqualTo(latestTime);
    }

    @Test
    void latestSavedVitalsDoNotFillMissingMetricsFromOlderMeasurements() {
        Doctor doctor = doctor("Vitals Doctor");
        Patient patient = patient(doctor, "V003");
        LocalDateTime latestTime = LocalDateTime.of(2026, 12, 4, 9, 0);
        savedVitals(patient, latestTime.minusDays(1), 80, "97");
        savedVitals(patient, latestTime, 0, "95.50");
        entityManager.flush();
        entityManager.clear();

        var result = medicalRecordService.getLatestVitals(actor(doctor.getUser(), "Doctor"), patient.getPatientId());

        assertThat(result.heartRate()).isNull();
        assertThat(result.spo2()).isEqualByComparingTo("95.50");
        assertThat(result.measuredAt()).isEqualTo(latestTime);
    }

    @Test
    void latestSavedVitalsAreEmptyWhenOnlyOtherPatientsHaveReadings() {
        Doctor doctor = doctor("Vitals Doctor");
        Patient patient = patient(doctor, "V004");
        Patient otherPatient = patient(doctor, "V005");
        savedVitals(otherPatient, LocalDateTime.of(2026, 12, 3, 8, 25), 80, "97");
        entityManager.flush();
        entityManager.clear();

        assertThat(medicalRecordService.getLatestVitals(
                actor(doctor.getUser(), "Doctor"), patient.getPatientId())).isNull();
    }

    @Test
    void latestSavedVitalsKeepValidHeartRateWithoutNonPositiveSpo2() {
        Doctor doctor = doctor("Vitals Doctor");
        Patient patient = patient(doctor, "V006");
        savedVitals(patient, LocalDateTime.of(2026, 12, 3, 8, 25), 78, "-1");
        entityManager.flush();
        entityManager.clear();

        var result = medicalRecordService.getLatestVitals(actor(doctor.getUser(), "Doctor"), patient.getPatientId());

        assertThat(result.heartRate()).isEqualTo(78);
        assertThat(result.spo2()).isNull();
    }

    private VitalReading savedVitals(Patient patient, LocalDateTime measuredAt, Integer heartRate, String spo2) {
        VitalReading reading = new VitalReading();
        reading.setPatient(patient);
        reading.setMeasuredAt(measuredAt);
        reading.setHeartRate(heartRate);
        reading.setSpo2(spo2 == null ? null : new BigDecimal(spo2));
        return entityManager.persist(reading);
    }

    @Test
    void deleteFutureDosesPreservesHistoryBoundaryAndOtherPrescriptions() {
        Doctor doctor = doctor("Test Doctor");
        Patient patient = patient(doctor, "P001");
        LocalDateTime cutoff = LocalDateTime.of(2026, 12, 9, 10, 0);
        Appointment appointment = appointment(patient, doctor, cutoff);
        Prescription prescription = entityManager.persist(Prescription.builder()
                .patient(patient).doctorId(doctor.getDoctorId())
                .appointmentId(appointment.getAppointmentId())
                .startDate(cutoff.toLocalDate()).status("Active").build());
        Prescription otherPrescription = entityManager.persist(Prescription.builder()
                .patient(patient).doctorId(doctor.getDoctorId())
                .appointmentId(appointment.getAppointmentId())
                .startDate(cutoff.toLocalDate()).status("Active").build());
        PrescriptionItem firstItem = medicationItem(prescription, "First medicine");
        PrescriptionItem secondItem = medicationItem(prescription, "Second medicine");
        PrescriptionItem otherItem = medicationItem(otherPrescription, "Other medicine");

        medicationDose(firstItem, patient, "Pending", cutoff.plusHours(1));
        medicationDose(secondItem, patient, "Pending", cutoff.plusHours(2));
        MedicationDose past = medicationDose(firstItem, patient, "Pending", cutoff.minusMinutes(1));
        MedicationDose atCutoff = medicationDose(firstItem, patient, "Pending", cutoff);
        MedicationDose taken = medicationDose(firstItem, patient, "Taken", cutoff.plusHours(1));
        MedicationDose missed = medicationDose(secondItem, patient, "Missed", cutoff.plusHours(1));
        MedicationDose other = medicationDose(otherItem, patient, "Pending", cutoff.plusHours(1));
        entityManager.flush();
        entityManager.clear();

        medicationDoseRepository.deleteFutureDoses(-1, "Pending", cutoff);
        assertThat(medicationDoseRepository.count()).isEqualTo(7);

        medicationDoseRepository.deleteFutureDoses(prescription.getPrescriptionId(), "Pending", cutoff);
        entityManager.clear();

        assertThat(medicationDoseRepository.findAll())
                .extracting(MedicationDose::getDoseId)
                .containsExactlyInAnyOrder(past.getDoseId(), atCutoff.getDoseId(),
                        taken.getDoseId(), missed.getDoseId(), other.getDoseId());
        assertThat(entityManager.find(Prescription.class, prescription.getPrescriptionId())).isNotNull();
        assertThat(entityManager.find(PrescriptionItem.class, firstItem.getItemId())).isNotNull();
        assertThat(entityManager.find(PrescriptionItem.class, secondItem.getItemId())).isNotNull();
    }

    private PrescriptionItem medicationItem(Prescription prescription, String name) {
        return entityManager.persist(PrescriptionItem.builder()
                .prescription(prescription).medicineName(name).dosage("1").unit("tablet")
                .frequencyPerDay(1).scheduleTimes("10:00").durationDays(1).build());
    }

    private MedicationDose medicationDose(PrescriptionItem item, Patient patient,
                                          String status, LocalDateTime scheduledAt) {
        return entityManager.persist(MedicationDose.builder()
                .prescriptionItem(item).patient(patient).status(status).scheduledAt(scheduledAt).build());
    }

    private User user(String name, UserRole role) {
        User user = new User();
        user.setFullName(name);
        user.setPhone("090" + nextPhone);
        user.setCccd("079" + nextPhone++ + "00");
        user.setPasswordHash("unused-test-hash");
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        return entityManager.persist(user);
    }

    private int nextPhone = 1000000;

    private Doctor doctor(String name) {
        Doctor doctor = new Doctor();
        doctor.setUser(user(name, UserRole.DOCTOR));
        doctor.setSpecialty("Geriatrics");
        doctor.setLicenseNumber("LIC-" + nextPhone++);
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(5);
        doctor.setRoom("101");
        return entityManager.persist(doctor);
    }

    private Patient patient(Doctor doctor, String code) {
        return entityManager.persist(Patient.builder()
                .userId(user("Patient " + code, UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(doctor == null ? null : doctor.getDoctorId())
                .patientCode(code).dateOfBirth(LocalDate.of(1950, 1, 1))
                .gender("Other").status("Active").build());
    }

    private FamilyMember familyMember(String name) {
        FamilyMember family = new FamilyMember();
        family.setUser(user(name, UserRole.FAMILY_MEMBER));
        family.setAddress("Test address");
        return entityManager.persist(family);
    }

    private void familyLink(FamilyMember family, Patient patient, String status) {
        FamilyLink link = new FamilyLink();
        link.setFamilyMember(family);
        link.setPatient(patient);
        link.setRequestedBy(family.getUser().getUserId());
        link.setRelationship("Child");
        link.setPrimaryContact(false);
        link.setStatus(status);
        link.setRequestedAt(LocalDateTime.of(2026, 12, 1, 8, 0));
        entityManager.persist(link);
    }

    private Appointment appointment(Patient patient, Doctor doctor, LocalDateTime start) {
        Appointment appointment = new Appointment();
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setScheduledStart(start);
        appointment.setScheduledEnd(start.plusMinutes(30));
        appointment.setStatus("Booked");
        return entityManager.persist(appointment);
    }

    private CurrentActor actor(User user, String role) {
        return new CurrentActor(user.getUserId(), role, "127.0.0.1");
    }

    private void assertForbidden(org.assertj.core.api.ThrowableAssert.ThrowingCallable action) {
        assertThatThrownBy(action).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }
}
