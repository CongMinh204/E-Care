package com.ecare.backend.controller;

import com.ecare.backend.entity.*;
import com.ecare.backend.security.AuthenticatedUser;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:adherence-tab;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "ecare.serial.enabled=false"
})
@Transactional
@DirtiesContext
class MedicationAdherenceIntegrationTest {
    /** Same clinic time zone the services use (Asia/Ho_Chi_Minh), so the test does not depend on the machine time zone. */
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired private WebApplicationContext context;
    @Autowired private EntityManager entities;
    private MockMvc mvc;
    private Doctor doctor;
    private Patient patient;
    private PrescriptionItem item;
    private int nextPhone = 6100000;
    private static final String TO = "2026-12-12T23:59:59";

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        doctor = new Doctor();
        doctor.setUser(user(UserRole.DOCTOR));
        doctor.setSpecialty("Geriatrics");
        doctor.setLicenseNumber("ADH-" + nextPhone++);
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(5);
        doctor.setRoom("101");
        entities.persist(doctor);
        patient = Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(doctor.getDoctorId()).patientCode("TEST-ADH")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entities.persist(patient);
        Appointment appointment = new Appointment();
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setStatus("Completed");
        appointment.setScheduledStart(LocalDateTime.of(2020, 1, 1, 8, 0));
        appointment.setScheduledEnd(LocalDateTime.of(2020, 1, 1, 8, 30));
        entities.persist(appointment);
        Prescription prescription = Prescription.builder().patient(patient).doctorId(doctor.getDoctorId())
                .appointmentId(appointment.getAppointmentId()).status("Active")
                .startDate(LocalDate.of(2020, 1, 1)).build();
        entities.persist(prescription);
        item = PrescriptionItem.builder().prescription(prescription).medicineName("Test medicine")
                .dosage("5").unit("mg").frequencyPerDay(1).scheduleTimes("08:15").durationDays(30).build();
        entities.persist(item);
    }

    @Test
    void allTimeIncludesOldPatientDosesAndExcludesFutureDoses() throws Exception {
        dose("2020-01-01T08:15:00", "Taken");
        dose("2026-12-10T08:15:00", "Missed");
        dose("2026-12-12T23:59:59", "Pending");
        dose("2026-12-13T00:00:00", "Pending");
        entities.flush();
        mvc.perform(get(path()).param("allTime", "true").param("to", TO).with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload.from").value("2020-01-01T00:00:00"))
                .andExpect(jsonPath("$.payload.to").value(TO))
                .andExpect(jsonPath("$.payload.totalDoses").value(3))
                .andExpect(jsonPath("$.payload.takenDoses").value(1))
                .andExpect(jsonPath("$.payload.missedDoses").value(1))
                .andExpect(jsonPath("$.payload.pendingDoses").value(1))
                .andExpect(jsonPath("$.payload.adherenceRate").value(50));
    }

    @Test
    void allTimeAndExplicitFromAreRejectedRatherThanSilentlyChangingTheRange() throws Exception {
        mvc.perform(get(path()).param("allTime", "true").param("from", "2026-12-01T00:00:00")
                        .param("to", TO).with(authentication(auth())))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void emptyAllTimeRangeKeepsTheExistingNumericResponseShape() throws Exception {
        mvc.perform(get(path()).param("allTime", "true").param("to", TO).with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.totalDoses").value(0))
                .andExpect(jsonPath("$.payload.adherenceRate").value(0))
                .andExpect(jsonPath("$.payload.from").value("2026-12-12T00:00:00"));
    }

    @Test
    void futureOnlyHistoryDoesNotMakeAnInvertedAllTimeRange() throws Exception {
        dose("2027-01-01T08:15:00", "Pending");
        entities.flush();
        mvc.perform(get(path()).param("allTime", "true").param("to", TO).with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.totalDoses").value(0))
                .andExpect(jsonPath("$.payload.from").value("2026-12-12T00:00:00"));
    }

    @Test
    void explicitDateRangeStillWorksAndPendingDoesNotDiluteThePercentage() throws Exception {
        dose("2026-12-06T00:00:00", "Taken");
        dose("2026-12-12T23:59:59", "Pending");
        dose("2026-12-05T23:59:59", "Missed");
        entities.flush();
        mvc.perform(get(path()).param("from", "2026-12-06T00:00:00").param("to", TO)
                        .with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.totalDoses").value(2))
                .andExpect(jsonPath("$.payload.adherenceRate").value(100));
    }

    @Test
    void anotherDoctorCannotReadTheNewAllTimeRange() throws Exception {
        User other = user(UserRole.DOCTOR);
        Doctor profile = new Doctor();
        profile.setUser(other);
        profile.setSpecialty("Geriatrics");
        profile.setLicenseNumber("ADH-OTHER");
        profile.setQualification("MD");
        profile.setYearsOfExperience(1);
        profile.setRoom("102");
        entities.persist(profile);
        entities.flush();
        var auth = new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(other.getUserId(), "Other Doctor", UserRole.DOCTOR), null,
                List.of(new SimpleGrantedAuthority("ROLE_DOCTOR")));
        mvc.perform(get(path()).param("allTime", "true").param("to", TO).with(authentication(auth)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void existingCreateApiSupportsTheNewTabWithoutM3AndKeepsHistoryOnEditAndStop() throws Exception {
        Medicine medicine = Medicine.builder().innName("Test medicine").strength("5mg")
                .defaultUnit("Viên").route("Uống").isActive(true).build();
        entities.persist(medicine);
        LocalDate start = LocalDate.now(CLINIC_ZONE).minusDays(2);
        Appointment visit = new Appointment();
        visit.setPatient(patient);
        visit.setDoctor(doctor);
        visit.setScheduledStart(LocalDate.now(CLINIC_ZONE).atTime(8, 0));
        visit.setScheduledEnd(LocalDate.now(CLINIC_ZONE).atTime(8, 30));
        visit.setStatus("Booked");
        visit.setCheckInTime(LocalDateTime.now(CLINIC_ZONE));
        entities.persist(visit);
        entities.flush();
        String items = """
                [{"medicineId":%d,"dosage":"5","unit":"mg","frequencyPerDay":2,
                  "scheduleTimes":"08:15,20:45","durationDays":%d,"instructions":"Dữ liệu thử nghiệm"}]
                """;
        mvc.perform(post("/api/v1/prescriptions").with(authentication(auth())).contentType("application/json")
                        .content("""
                                {"patientId":%d,"appointmentId":%d,"startDate":"%s","items":%s}
                                """.formatted(patient.getPatientId(), visit.getAppointmentId(), start,
                                items.formatted(medicine.getMedicineId(), 5))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.payload.status").value("Active"))
                .andExpect(jsonPath("$.payload.appointmentId").value(visit.getAppointmentId()));
        Prescription created = entities.createQuery(
                        "select p from Prescription p where p.appointmentId = :id", Prescription.class)
                .setParameter("id", visit.getAppointmentId()).getSingleResult();
        int id = created.getPrescriptionId();
        var original = entities.createQuery("""
                        select d from MedicationDose d where d.prescriptionItem.prescription.prescriptionId = :id
                        order by d.scheduledAt
                        """, MedicationDose.class).setParameter("id", id).getResultList();
        assertThat(original).hasSize(10);
        original.get(0).setStatus("Taken");
        original.get(1).setStatus("Missed");
        var historical = new HashMap<Long, String>();
        LocalDateTime cutoff = LocalDateTime.now(CLINIC_ZONE);
        for (MedicationDose dose : original) {
            if (!dose.getScheduledAt().isAfter(cutoff)) historical.put(dose.getDoseId(), dose.getStatus());
        }
        entities.flush();
        mvc.perform(get("/api/v1/patients/" + patient.getPatientId() + "/prescriptions")
                        .with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload[0].prescriptionId").value(id));
        mvc.perform(put("/api/v1/prescriptions/" + id).with(authentication(auth())).contentType("application/json")
                        .content("""
                                {"startDate":"%s","items":%s}
                                """.formatted(start, items.formatted(medicine.getMedicineId(), 7))))
                .andExpect(status().isMethodNotAllowed());
        mvc.perform(patch("/api/v1/prescriptions/" + id + "/stop").with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.status").value("Cancelled"));
        entities.flush();
        entities.clear();
        for (var entry : historical.entrySet()) {
            MedicationDose kept = entities.find(MedicationDose.class, entry.getKey());
            assertThat(kept).isNotNull();
            assertThat(kept.getStatus()).isEqualTo(entry.getValue());
        }
        Long futurePending = entities.createQuery("""
                        select count(d) from MedicationDose d
                        where d.prescriptionItem.prescription.prescriptionId = :id
                          and d.status = 'Pending' and d.scheduledAt > :cutoff
                        """, Long.class).setParameter("id", id).setParameter("cutoff", cutoff).getSingleResult();
        assertThat(futurePending).isZero();
        mvc.perform(get("/api/v1/prescriptions/" + id).with(authentication(auth())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.status").value("Cancelled"))
                .andExpect(jsonPath("$.payload.items.length()").value(1));
    }

    private String path() {
        return "/api/v1/patients/" + patient.getPatientId() + "/medication-adherence";
    }

    private void dose(String at, String status) {
        entities.persist(MedicationDose.builder().patient(patient).prescriptionItem(item)
                .scheduledAt(LocalDateTime.parse(at)).status(status).build());
    }

    private User user(UserRole role) {
        User user = new User();
        user.setFullName("Adherence test " + nextPhone);
        user.setPhone("091" + nextPhone++);
        user.setCccd("00" + user.getPhone());
        user.setPasswordHash("unused-test-hash");
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        entities.persist(user);
        return user;
    }

    private UsernamePasswordAuthenticationToken auth() {
        return new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(doctor.getUser().getUserId(), "Test Doctor", UserRole.DOCTOR), null,
                List.of(new SimpleGrantedAuthority("ROLE_DOCTOR")));
    }
}
