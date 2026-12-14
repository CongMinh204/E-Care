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
class PrescriptionEditRulesIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private EntityManager entities;
    private MockMvc mvc;
    private Doctor doctor;
    private Patient patient;
    private Prescription rx;
    private PrescriptionItem original;
    private Medicine medicine;
    private Medicine replacement;
    private final LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));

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
        var pending = dose(today.atTime(8, 15), "Pending");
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
    void diagnosisCannotBeChangedByForgingTheReadOnlyInput() throws Exception {
        mvc.perform(update(today.minusDays(1), "Changed diagnosis", "null", item(original.getItemId(),
                        medicine.getMedicineId(), "Locked medicine 5mg", "mg", 10)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PRESCRIPTION_DIAGNOSIS_LOCKED"));
        assertThat(original.isCurrent()).isTrue();
        assertThat(rx.getDiagnosis()).isEqualTo("Original diagnosis");
    }

    @Test
    void startedCourseDateIsLockedEvenWithoutCompletedDoses() throws Exception {
        mvc.perform(read()).andExpect(status().isOk()).andExpect(jsonPath("$.payload.startDateEditable").value(false));
        mvc.perform(update(today.plusDays(1), "Original diagnosis", "null", normalItem(10)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PRESCRIPTION_START_DATE_LOCKED"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"Taken", "Missed"})
    void completedDoseOnAnyVersionLocksEvenAFutureCourse(String status) throws Exception {
        rx.setStartDate(today.plusDays(3));
        original.setCurrent(false);
        dose(LocalDateTime.now().minusHours(1), status);
        entities.flush();
        mvc.perform(read()).andExpect(status().isOk()).andExpect(jsonPath("$.payload.startDateEditable").value(false));
        mvc.perform(update(today.plusDays(4), "Original diagnosis", "null", item(null,
                        replacement.getMedicineId(), "New medicine 10mg", "Viên", 7)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PRESCRIPTION_START_DATE_LOCKED"));
    }

    @Test
    void futureCourseWithoutCompletedDosesCanMoveAndHasADerivedInclusiveEndDate() throws Exception {
        rx.setStartDate(today.plusDays(3));
        entities.flush();
        mvc.perform(read()).andExpect(status().isOk()).andExpect(jsonPath("$.payload.startDateEditable").value(true));
        mvc.perform(update(today.plusDays(4), "Original diagnosis", "\"1999-01-01\"", normalItem(10)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.startDate").value(today.plusDays(4).toString()))
                .andExpect(jsonPath("$.payload.endDate").value(today.plusDays(13).toString()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"medicineId", "medicineName", "unit"})
    void existingMedicineIdentityAndUnitCannotBeChanged(String field) throws Exception {
        int id = field.equals("medicineId") ? replacement.getMedicineId() : medicine.getMedicineId();
        String name = field.equals("medicineName") ? "Forged name" : "Locked medicine 5mg";
        String unit = field.equals("unit") ? "Viên" : "mg";
        mvc.perform(update(rx.getStartDate(), "Original diagnosis", "null",
                        item(original.getItemId(), id, name, unit, 10)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PRESCRIPTION_ITEM_LOCKED"));
        assertThat(original.isCurrent()).isTrue();
        assertThat(original.getDosage()).isEqualTo("5");
    }

    @Test
    void foreignOrRetiredItemReferencesAreRejectedWithoutRetiringTheCurrentLine() throws Exception {
        mvc.perform(update(rx.getStartDate(), "Original diagnosis", "null",
                        item(Integer.MAX_VALUE, medicine.getMedicineId(), "Locked medicine 5mg", "mg", 10)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PRESCRIPTION_ITEM_LOCKED"));
        original.setCurrent(false);
        entities.flush();
        mvc.perform(update(rx.getStartDate(), "Original diagnosis", "null", normalItem(10)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PRESCRIPTION_ITEM_LOCKED"));
    }

    @Test
    void legacyReconciliationIsExplicitAndStillKeepsTheOriginalUnit() throws Exception {
        original.setMedicineId(null);
        entities.flush();
        mvc.perform(update(rx.getStartDate(), "Original diagnosis", "null",
                        item(original.getItemId(), replacement.getMedicineId(), "New medicine 10mg", "mg", 10)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.items[0].medicineId").doesNotExist())
                .andExpect(jsonPath("$.payload.items[1].medicineId").value(replacement.getMedicineId()))
                .andExpect(jsonPath("$.payload.items[1].unit").value("mg"));
        assertThat(original.getMedicineName()).isEqualTo("Locked medicine 5mg");
    }

    @Test
    void legacyReconciliationCannotSilentlyReplaceTheOriginalUnit() throws Exception {
        original.setMedicineId(null);
        entities.flush();
        mvc.perform(update(rx.getStartDate(), "Original diagnosis", "null",
                        item(original.getItemId(), replacement.getMedicineId(), "New medicine 10mg", "Viên", 10)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PRESCRIPTION_ITEM_LOCKED"));
        assertThat(original.isCurrent()).isTrue();
    }

    @Test
    void catalogRenameDoesNotRenameAnExistingSnapshotAndOmittedDiagnosisStaysUnchanged() throws Exception {
        medicine.setInnName("Renamed catalog entry");
        entities.flush();
        mvc.perform(put("/api/v1/prescriptions/" + rx.getPrescriptionId()).with(authentication(auth()))
                        .contentType("application/json").content("""
                                {"startDate":"%s","items":[%s]}
                                """.formatted(rx.getStartDate(), normalItem(10))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.diagnosis").value("Original diagnosis"))
                .andExpect(jsonPath("$.payload.items[1].medicineName").value("Locked medicine 5mg"));
    }

    @Test
    void oldClientsCannotChangeAnExistingCatalogMedicinesUnitByOmittingItemId() throws Exception {
        mvc.perform(update(rx.getStartDate(), "Original diagnosis", "null",
                        item(null, medicine.getMedicineId(), "Locked medicine 5mg", "Viên", 10)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PRESCRIPTION_ITEM_LOCKED"));
    }

    @Test
    void editCreatesNewVersionsButPreservesAllHistoricalDoseSnapshots() throws Exception {
        MedicationDose taken = dose(LocalDateTime.now().minusDays(1), "Taken");
        MedicationDose missed = dose(LocalDateTime.now().minusHours(2), "Missed");
        MedicationDose pastPending = dose(LocalDateTime.now().minusHours(1), "Pending");
        MedicationDose futurePending = dose(LocalDateTime.now().plusDays(30), "Pending");
        entities.flush();
        Long takenId = taken.getDoseId();
        Long missedId = missed.getDoseId();
        Long pendingId = pastPending.getDoseId();
        Long removedId = futurePending.getDoseId();
        int oldId = original.getItemId();
        String current = normalItem(7).replace("\"dosage\":\"5\"", "\"dosage\":\"1/2\"");
        String added = item(null, replacement.getMedicineId(), "New medicine 10mg", "Viên", 14);
        mvc.perform(update(rx.getStartDate(), "Original diagnosis", "\"2099-01-01\"", current + "," + added))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.endDate").value(rx.getStartDate().plusDays(13).toString()))
                .andExpect(jsonPath("$.payload.items.length()").value(3))
                .andExpect(jsonPath("$.payload.appointmentId").value(rx.getAppointmentId()))
                .andExpect(jsonPath("$.payload.doctorId").value(doctor.getDoctorId()))
                .andExpect(jsonPath("$.payload.patientId").value(patient.getPatientId()));
        entities.flush();
        entities.clear();
        for (Long doseId : List.of(takenId, missedId, pendingId)) {
            MedicationDose retained = entities.find(MedicationDose.class, doseId);
            assertThat(retained.getPrescriptionItem().getItemId()).isEqualTo(oldId);
            assertThat(retained.getPrescriptionItem().getDosage()).isEqualTo("5");
            assertThat(retained.getPrescriptionItem().getUnit()).isEqualTo("mg");
            assertThat(retained.getPrescriptionItem().getMedicineName()).isEqualTo("Locked medicine 5mg");
        }
        assertThat(entities.find(MedicationDose.class, removedId)).isNull();
        assertThat(entities.find(PrescriptionItem.class, oldId).isCurrent()).isFalse();
    }

    @Test
    void removingMedicineRetiresItsItemWithoutDeletingPastDoses() throws Exception {
        MedicationDose past = dose(LocalDateTime.now().minusDays(1), "Taken");
        entities.flush();
        Long doseId = past.getDoseId();
        int oldId = original.getItemId();
        mvc.perform(update(rx.getStartDate(), "Original diagnosis", "null",
                        item(null, replacement.getMedicineId(), "New medicine 10mg", "Viên", 7)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.items.length()").value(2));
        entities.flush();
        entities.clear();
        assertThat(entities.find(PrescriptionItem.class, oldId).isCurrent()).isFalse();
        assertThat(entities.find(MedicationDose.class, doseId).getStatus()).isEqualTo("Taken");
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
