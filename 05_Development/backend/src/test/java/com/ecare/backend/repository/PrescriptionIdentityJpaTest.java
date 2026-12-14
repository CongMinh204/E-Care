package com.ecare.backend.repository;

import com.ecare.backend.dto.prescription.CreatePrescriptionRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.entity.*;
import com.ecare.backend.service.AuditLogService;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.PatientAccessService;
import com.ecare.backend.service.PrescriptionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest(showSql = false, properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:prescriptionIdentity;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({PatientAccessService.class, PrescriptionService.class})
class PrescriptionIdentityJpaTest {
    @Autowired private TestEntityManager entities;
    @Autowired private PrescriptionService service;
    @Autowired private MedicationDoseRepository doses;
    @MockitoBean private AuditLogService audit;

    @Test
    void repeatedUpdatesKeepOneCurrentRegimenAndPreserveHistoricalDosesAfterReload() {
        User doctorUser = user("Test Doctor", "0901110001", UserRole.DOCTOR);
        Doctor doctor = new Doctor();
        doctor.setUser(doctorUser);
        doctor.setSpecialty("Geriatrics");
        doctor.setLicenseNumber("TEST-RX-LIC");
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(5);
        doctor.setRoom("101");
        entities.persist(doctor);
        User patientUser = user("Test Patient", "0901110002", UserRole.ELDERLY);
        Patient patient = entities.persist(Patient.builder().userId(patientUser.getUserId())
                .responsibleDoctorId(doctor.getDoctorId()).patientCode("TEST-RX")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build());
        Appointment appointment = new Appointment();
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setScheduledStart(LocalDate.now().atTime(8, 0));
        appointment.setScheduledEnd(LocalDate.now().atTime(8, 30));
        appointment.setStatus("Completed");
        entities.persist(appointment);
        Medicine first = medicine("2.5mg");
        Medicine second = medicine("5mg");
        CurrentActor actor = new CurrentActor(doctorUser.getUserId(), "Doctor", "127.0.0.1");
        var created = service.createPrescription(actor, CreatePrescriptionRequest.builder()
                .patientId(patient.getPatientId()).appointmentId(appointment.getAppointmentId())
                .startDate(LocalDate.now().minusDays(10)).items(List.of(item(first.getMedicineId()))).build());
        entities.flush();
        List<MedicationDose> originalDoses = doses.findAll();
        originalDoses.get(0).setStatus("Taken");
        originalDoses.get(1).setStatus("Missed");
        entities.flush();
        List<Long> originalIds = originalDoses.stream().map(dose -> dose.getDoseId()).toList();

        for (int revision = 1; revision <= 2; revision++) {
            service.updatePrescription(actor, created.getPrescriptionId(), UpdatePrescriptionRequest.builder()
                    .startDate(created.getStartDate())
                    .items(List.of(PrescriptionItemRequest.builder().medicineId(second.getMedicineId())
                            .dosage("1").unit("Viên").frequencyPerDay(1).scheduleTimes("07:30")
                            .durationDays(15 + revision).instructions("Dữ liệu thử nghiệm").build())).build());
            entities.flush();
            entities.clear();
        }
        var reloaded = service.getPrescription(actor, created.getPrescriptionId());

        assertThat(reloaded.getItems()).hasSize(3);
        assertThat(reloaded.getItems()).filteredOn(row -> row.isCurrent())
                .extracting(row -> row.getMedicineId()).containsExactly(second.getMedicineId());
        assertThat(reloaded.getItems()).filteredOn(row -> !row.isCurrent()).hasSize(2);
        assertThat(doses.findAllById(originalIds)).extracting(dose -> dose.getStatus())
                .containsExactlyInAnyOrder("Taken", "Missed", "Pending");
        long todayDose = LocalTime.now().isBefore(LocalTime.of(7, 30)) ? 1 : 0;
        assertThat(doses.count()).isEqualTo(3 + 6 + todayDose);

        // A retired medicine version must not block a new current prescription.
        assertThat(service.createPrescription(actor, CreatePrescriptionRequest.builder()
                .patientId(patient.getPatientId()).appointmentId(appointment.getAppointmentId())
                .startDate(LocalDate.now().plusDays(2)).items(List.of(item(first.getMedicineId()))).build())
                .getItems()).hasSize(1);
    }

    private User user(String name, String phone, UserRole role) {
        User user = new User();
        user.setFullName(name);
        user.setPhone(phone);
        user.setCccd("00" + phone); // required since V7; unique like the phone
        user.setPasswordHash("unused-test-hash");
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        return entities.persist(user);
    }

    private Medicine medicine(String strength) {
        return entities.persist(Medicine.builder().innName("Bisoprolol").brandName("Concor")
                .strength(strength).defaultUnit("Viên").route("Uống").isActive(true).build());
    }

    private PrescriptionItemRequest item(int medicineId) {
        return PrescriptionItemRequest.builder().medicineId(medicineId)
                .dosage("1").unit("Viên").frequencyPerDay(1).scheduleTimes("07:30")
                .durationDays(3).instructions("Dữ liệu thử nghiệm").build();
    }
}
