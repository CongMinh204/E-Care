package com.ecare.backend.controller;

import com.ecare.backend.entity.*;
import com.ecare.backend.security.AuthenticatedUser;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:prescription-edit;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "ecare.serial.enabled=false"
})
@Transactional
@DirtiesContext
class PrescriptionImmutabilityIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private EntityManager entities;
    private MockMvc mvc;
    private Doctor doctor;
    private Patient patient;
    private Prescription rx;
    private PrescriptionItem original;
    private Medicine medicine;
    private Medicine replacement;
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final LocalDate today = LocalDate.now(CLINIC_ZONE);

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        User actor = user("0916200001", UserRole.DOCTOR);
        doctor = new Doctor();
        doctor.setUser(actor);
        doctor.setSpecialty("Geriatrics");
        doctor.setLicenseNumber("TEST-EDIT");
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(5);
        doctor.setRoom("101");
        entities.persist(doctor);
        patient = Patient.builder().userId(user("0916200002", UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(doctor.getDoctorId()).patientCode("TEST-EDIT")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entities.persist(patient);
        Appointment appointment = new Appointment();
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setStatus("Completed");
        appointment.setScheduledStart(today.minusDays(1).atTime(8, 0));
        appointment.setScheduledEnd(today.minusDays(1).atTime(8, 30));
        entities.persist(appointment);
        medicine = Medicine.builder().innName("Locked medicine").strength("5mg")
                .defaultUnit("Viên").route("Uống").isActive(true).build();
        replacement = Medicine.builder().innName("New medicine").strength("10mg")
                .defaultUnit("Viên").route("Uống").isActive(true).build();
        entities.persist(medicine);
        entities.persist(replacement);
        rx = Prescription.builder().patient(patient).doctorId(doctor.getDoctorId())
                .appointmentId(appointment.getAppointmentId()).diagnosis("Original diagnosis")
                .status("Active").startDate(today.minusDays(1)).endDate(today.plusDays(60)).build();
        entities.persist(rx);
        original = PrescriptionItem.builder().prescription(rx).medicineId(medicine.getMedicineId())
                .medicineName("Locked medicine 5mg").dosage("5").unit("mg")
                .frequencyPerDay(1).scheduleTimes("08:15").durationDays(10)
                .instructions("Original instructions").build();
        entities.persist(original);
        entities.flush();
    }

    @Test
    void catalogDescriptionAccompaniesTheSavedNameOnPrescriptionsDosesAndConfirmation() throws Exception {
        medicine.setViName("Mô tả tiếng Việt");
        medicine.setInnName("Renamed in catalog");
        var pending = dose(LocalDateTime.now(CLINIC_ZONE).truncatedTo(ChronoUnit.MINUTES), "Pending");
        var elderly = new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(patient.getUserId(), "Test Elderly", UserRole.ELDERLY), null,
                List.of(new SimpleGrantedAuthority("ROLE_ELDERLY")));
        entities.flush();
        entities.clear();
        String path = "/api/v1/patients/" + patient.getPatientId();
        mvc.perform(get(path + "/prescriptions").with(authentication(elderly)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload[0].items[0].medicineName").value("Locked medicine 5mg"))
                .andExpect(jsonPath("$.payload[0].items[0].viName").value("Mô tả tiếng Việt"));
        mvc.perform(get(path + "/medication-doses").with(authentication(elderly))
                        .param("from", today + "T00:00:00").param("to", today + "T23:59:59"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload[0].medicineName").value("Locked medicine 5mg"))
                .andExpect(jsonPath("$.payload[0].viName").value("Mô tả tiếng Việt"));
        mvc.perform(post("/api/v1/medication-doses/" + pending.getDoseId() + "/confirm")
                        .with(authentication(elderly)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.viName").value("Mô tả tiếng Việt"));
    }

    @Test
    void legacyItemKeepsItsSavedNameWithoutGuessingADescription() throws Exception {
        medicine.setViName("Mô tả tiếng Việt");
        original.setMedicineId(null);
        entities.flush();
        entities.clear();
        mvc.perform(get("/api/v1/prescriptions/" + rx.getPrescriptionId()).with(authentication(auth())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.items[0].medicineName").value("Locked medicine 5mg"))
                .andExpect(jsonPath("$.payload.items[0].viName").doesNotExist());
    }

    @Test
    void issuedCourseIsImmutableAndHistorySurvivesRejectedPut() throws Exception {
        rx.setStartDate(today.plusDays(3));
        var taken = dose(LocalDateTime.now(CLINIC_ZONE).minusDays(1), "Taken");
        var missed = dose(LocalDateTime.now(CLINIC_ZONE).minusHours(1), "Missed");
        entities.flush();
        mvc.perform(read()).andExpect(status().isOk()).andExpect(jsonPath("$.payload.startDateEditable").value(false));
        mvc.perform(update(today.plusDays(4), "Changed", "null", normalItem(7)))
                .andExpect(status().isMethodNotAllowed()).andExpect(header().string("Allow", "GET"))
                .andExpect(jsonPath("$.code").value("HTTP_ERROR"));
        entities.refresh(rx);
        assertThat(rx.getDiagnosis()).isEqualTo("Original diagnosis");
        assertThat(original.isCurrent()).isTrue();
        assertThat(entities.find(MedicationDose.class, taken.getDoseId()).getStatus()).isEqualTo("Taken");
        assertThat(entities.find(MedicationDose.class, missed.getDoseId()).getStatus()).isEqualTo("Missed");
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "\"appointmentId\":null,"})
    void standaloneCreatesWithoutChangingTheOldVisit(String appointmentField) throws Exception {
        long visitsBefore = entities.createQuery("select count(a) from Appointment a", Long.class).getSingleResult();
        var result = mvc.perform(post("/api/v1/prescriptions").with(authentication(auth()))
                .contentType("application/json").content("""
                    {%s"patientId":%d,"diagnosis":"New course","startDate":"%s","items":[%s]}
                    """.formatted(appointmentField, patient.getPatientId(), today,
                            item(null, replacement.getMedicineId(), "New medicine 10mg", "Viên", 7))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.payload.appointmentId").doesNotExist())
                .andExpect(jsonPath("$.payload.startDateEditable").value(false)).andReturn();
        int id = com.jayway.jsonpath.JsonPath.read(result.getResponse().getContentAsString(), "$.payload.prescriptionId");
        assertThat(entities.find(Prescription.class, id).getAppointmentId()).isNull();
        assertThat(entities.createQuery("select count(a) from Appointment a", Long.class).getSingleResult()).isEqualTo(visitsBefore);
        assertThat(entities.createQuery("select count(d) from MedicationDose d where d.prescriptionItem.prescription.prescriptionId = :id", Long.class)
                .setParameter("id", id).getSingleResult()).isEqualTo(14);
        var service = context.getBean(com.ecare.backend.service.PrescriptionService.class);
        var medicines = service.itemsOfAppointments(List.of(rx.getAppointmentId()));
        assertThat(medicines.get(rx.getAppointmentId())).extracting(i -> i.getMedicineId()).containsExactly(medicine.getMedicineId());
    }

    @Test
    void standaloneRequiresTheResponsibleDoctor() throws Exception {
        patient.setResponsibleDoctorId(null);
        entities.flush();
        mvc.perform(post("/api/v1/prescriptions").with(authentication(auth()))
                .contentType("application/json").content("""
                    {"patientId":%d,"startDate":"%s","items":[%s]}
                    """.formatted(patient.getPatientId(), today,
                            item(null, replacement.getMedicineId(), "New medicine 10mg", "Viên", 7))))
                .andExpect(status().isForbidden());
    }

    private MockHttpServletRequestBuilder read() {
        return get("/api/v1/prescriptions/" + rx.getPrescriptionId()).with(authentication(auth()));
    }

    private MockHttpServletRequestBuilder update(LocalDate start, String diagnosis, String end, String items) {
        return put("/api/v1/prescriptions/" + rx.getPrescriptionId()).with(authentication(auth()))
                .contentType("application/json").content("""
                        {"diagnosis":"%s","startDate":"%s","endDate":%s,"items":[%s],"notes":"Updated note"}
                        """.formatted(diagnosis, start, end, items));
    }

    private String normalItem(int days) {
        return item(original.getItemId(), medicine.getMedicineId(), "Locked medicine 5mg", "mg", days);
    }

    private String item(Integer itemId, int medicineId, String name, String unit, int days) {
        return """
                {"itemId":%s,"medicineId":%d,"medicineName":"%s","dosage":"5","unit":"%s",
                 "frequencyPerDay":2,"scheduleTimes":"08:15,20:45","durationDays":%d,"instructions":"Updated instructions"}
                """.formatted(itemId, medicineId, name, unit, days);
    }

    private MedicationDose dose(LocalDateTime at, String status) {
        MedicationDose dose = MedicationDose.builder().patient(patient).prescriptionItem(original)
                .scheduledAt(at).status(status).build();
        entities.persist(dose);
        return dose;
    }

    private User user(String phone, UserRole role) {
        User user = new User();
        user.setFullName("Test prescription edit");
        user.setPhone(phone);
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
