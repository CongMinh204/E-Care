package com.ecare.backend.controller;

import com.ecare.backend.entity.*;
import com.ecare.backend.security.AuthenticatedUser;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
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

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:medical-record-api;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop", "ecare.serial.enabled=false"
})
@Transactional
@DirtiesContext
class MedicalRecordApiIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private EntityManager em;
    private MockMvc mvc;
    private Doctor owner;
    private Patient patient;
    private int account = 1;
    private final LocalDateTime day = LocalDateTime.of(2026, 12, 14, 9, 30);

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        owner = doctor("Responsible Doctor", "Nội tổng quát");
        patient = Patient.builder().userId(user(UserRole.ELDERLY, "Test Patient").getUserId())
                .patientCode("REC-01").responsibleDoctorId(owner.getDoctorId())
                .dateOfBirth(LocalDate.of(1952, 3, 12)).gender("Male").status("Active").build();
        em.persist(patient);
        em.persist(MedicalRecord.builder().patient(patient).allergies("Penicillin").build());
    }

    @Test
    void latestVitalsUsesWatchSourceAndNeverFallsBackToNewerExamOrUnknownReadings() throws Exception {
        Device device = new Device();
        device.setDeviceUid("TEST-WATCH-LATEST");
        device.setPatient(patient);
        device.setStatus("Active");
        device.setAssignedAt(day.minusDays(1));
        em.persist(device);

        VitalReading watch = new VitalReading();
        watch.setPatient(patient);
        watch.setDevice(device);
        watch.setHeartRate(74);
        watch.setSpo2(new BigDecimal("98"));
        watch.setMeasuredAt(day);
        em.persist(watch);

        Appointment appointment = visit(owner, day.plusHours(1), "Completed", "Exam note");
        VitalReading exam = new VitalReading();
        exam.setPatient(patient);
        exam.setAppointmentId(appointment.getAppointmentId());
        exam.setRecordedBy(owner.getUser());
        exam.setHeartRate(85);
        exam.setMeasuredAt(day.plusHours(1));
        em.persist(exam);

        VitalReading unknown = new VitalReading();
        unknown.setPatient(patient);
        unknown.setHeartRate(99);
        unknown.setMeasuredAt(day.plusHours(2));
        em.persist(unknown);
        em.flush();

        String endpoint = "/api/v1/patients/" + patient.getPatientId() + "/vitals/latest";
        mvc.perform(get(endpoint).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.heartRate").value(74))
                .andExpect(jsonPath("$.payload.spo2").value(98))
                .andExpect(jsonPath("$.payload.measuredAt").value("2026-12-14T09:30:00"));

        em.remove(watch);
        em.flush();
        mvc.perform(get(endpoint).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @Test
    void latestExamVitalsMatchesTheRecordVisitWithoutFallingBackToOtherMeasurements() throws Exception {
        Appointment oldVisit = visit(owner, day.minusDays(2), "Completed", "Older exam");
        examReading(oldVisit, day.plusDays(4), 77, "96");
        Appointment measuredVisit = visit(owner, day.minusDays(1), "Completed", "Measured exam");
        examReading(measuredVisit, day.minusDays(1), 0, "98");
        Appointment latest = visit(owner, day, "Completed", "Latest exam");
        Appointment draft = visit(owner, day.plusHours(1), "Booked", "Private draft");
        examReading(draft, day.plusHours(1), 140, "90");

        Device device = new Device();
        device.setDeviceUid("TEST-EXAM-EXCLUDED-WATCH");
        device.setPatient(patient);
        device.setStatus("Active");
        device.setAssignedAt(day.minusDays(3));
        em.persist(device);
        VitalReading watch = examReading(null, day.plusHours(2), 150, "91");
        watch.setDevice(device);
        examReading(null, day.plusHours(3), 160, "92");
        em.flush();

        String endpoint = "/api/v1/patients/" + patient.getPatientId() + "/vitals/latest-exam";
        mvc.perform(get(endpoint).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload").doesNotExist());
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.latestCompletedVisit.appointmentId").value(latest.getAppointmentId()))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals").doesNotExist());

        VitalReading selected = examReading(latest, day, 0, "95");
        em.flush();
        mvc.perform(get(endpoint).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.heartRate").doesNotExist())
                .andExpect(jsonPath("$.payload.spo2").value(95))
                .andExpect(jsonPath("$.payload.measuredAt").value("2026-12-14T09:30:00"));
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.heartRate").doesNotExist())
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.spo2").value(95));
        byte[] pdf = mvc.perform(get(path() + ".pdf").with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        try (var document = org.apache.pdfbox.Loader.loadPDF(pdf)) {
            String text = new org.apache.pdfbox.text.PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            String examination = text.substring(text.indexOf("IV. KHÁM BỆNH"), text.indexOf("THÔNG TIN BỔ SUNG"));
            org.assertj.core.api.Assertions.assertThat(examination)
                    .contains("Mạch: lần/phút", "SpO₂: 95 %")
                    .doesNotContain("77", "98", "140", "150", "160");
        }

        em.remove(selected);
        em.flush();
        mvc.perform(get(endpoint).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload").doesNotExist());
    }

    @Test
    void latestExamVitalsEnforcesAuthenticationPatientAccessAndNotFound() throws Exception {
        String endpoint = "/api/v1/patients/" + patient.getPatientId() + "/vitals/latest-exam";
        mvc.perform(get(endpoint))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        Doctor stranger = doctor("Unrelated Doctor", "Other specialty");
        mvc.perform(get(endpoint).with(authentication(auth(stranger.getUser()))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get("/api/v1/patients/999999/vitals/latest-exam").with(authentication(auth(owner.getUser()))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void returnsLatestCompletedVisitWithoutUsingFutureBookingsAndBreaksTimeTies() throws Exception {
        Doctor examiner = doctor("Examining Doctor", "Tim mạch");
        visit(owner, day.minusDays(1), "Completed", "Old note");
        visit(owner, day, "Completed", "Earlier ID");
        Appointment selected = visit(examiner, day, "Completed", "Saved disease course");
        visit(owner, day.plusDays(1), "Booked", "Private draft");
        visit(owner, day.plusDays(2), "Cancelled", "Cancelled note");
        em.flush();
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.latestCompletedVisit.appointmentId").value(selected.getAppointmentId()))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.doctorName").value("Examining Doctor"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.specialty").value("Tim mạch"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.reason").value("Saved visit reason"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.symptoms").value("Saved disease course"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.findings").value("Saved findings"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.diagnosis").value("Saved diagnosis"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.advice").value("Saved advice"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.checkInTime").value("2026-12-14T09:15:00"))
                .andExpect(jsonPath("$.payload.appointments.length()").value(5));
    }

    @Test
    void selectedVisitVitalsRemainPartialAndConsistentAfterHistoryUpdate() throws Exception {
        Appointment selected = visit(owner, day, "Completed", "Saved history");
        VitalReading reading = new VitalReading();
        reading.setPatient(patient);
        reading.setAppointmentId(selected.getAppointmentId());
        reading.setSystolicBp(125);
        reading.setDiastolicBp(80);
        reading.setTemperature(new BigDecimal("36.5"));
        reading.setMeasuredAt(day);
        em.persist(reading);
        VitalReading watch = new VitalReading();
        watch.setPatient(patient);
        watch.setHeartRate(155);
        watch.setSpo2(new BigDecimal("91"));
        watch.setMeasuredAt(day.plusHours(1));
        em.persist(watch);
        em.flush();

        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.systolicBp").value(125))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.diastolicBp").value(80))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.temperature").value(36.5))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.heartRate").doesNotExist())
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.spo2").doesNotExist())
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.measuredAt").value("2026-12-14T09:30:00"));
        mvc.perform(put(path()).with(authentication(auth(owner.getUser())))
                        .contentType("application/json").content("{\"allergies\":\"New allergy\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.systolicBp").value(125))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.vitals.heartRate").doesNotExist());
    }

    @Test
    void omitsLatestCompletedVisitWhenOnlyABookingExists() throws Exception {
        visit(owner, day, "Booked", "Private draft");
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.allergies").value("Penicillin"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit").doesNotExist());
    }

    @Test
    void historyUpdateRetainsLatestCompletedVisit() throws Exception {
        Appointment selected = visit(owner, day, "Completed", "Saved history");
        mvc.perform(put(path()).with(authentication(auth(owner.getUser())))
                        .contentType("application/json").content("{\"allergies\":\"New allergy\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.allergies").value("New allergy"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.appointmentId").value(selected.getAppointmentId()))
                .andExpect(jsonPath("$.payload.latestCompletedVisit.symptoms").value("Saved history"));
        org.assertj.core.api.Assertions.assertThat(selected.getSymptoms()).isEqualTo("Saved history");
    }

    @Test
    void familyReaderDoesNotReceiveDoctorExamNotes() throws Exception {
        visit(owner, day, "Completed", "Internal disease course");
        User relative = user(UserRole.FAMILY_MEMBER, "Relative");
        FamilyMember family = new FamilyMember();
        family.setUser(relative);
        family.setAddress("Test address");
        em.persist(family);
        FamilyLink link = new FamilyLink();
        link.setFamilyMember(family); link.setPatient(patient); link.setRequestedBy(relative.getUserId());
        link.setRelationship("Child"); link.setStatus("Accepted"); link.setRequestedAt(day);
        em.persist(link);
        mvc.perform(get(path()).with(authentication(auth(relative))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.allergies").value("Penicillin"))
                .andExpect(jsonPath("$.payload.latestCompletedVisit").doesNotExist());
    }

    private String path() { return "/api/v1/patients/" + patient.getPatientId() + "/medical-record"; }

    @Test
    void primaryContactIsFilteredByPatientAcceptedStatusAndPrimaryFlag() throws Exception {
        patient.setEmergencyContact("Liên hệ người thân đã liên kết");
        relative(patient, "Wrong pending", "Pending", true);
        relative(patient, "Wrong rejected", "Rejected", true);
        relative(patient, "Wrong secondary", "Accepted", false);
        FamilyLink primary = relative(patient, "Nguyễn Thị Hà", "Accepted", true);
        Patient other = Patient.builder().userId(user(UserRole.ELDERLY, "Other patient").getUserId())
                .patientCode("REC-OTHER").dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        em.persist(other);
        relative(other, "Wrong patient", "Accepted", true);
        em.flush(); em.clear();
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload.primaryFamilyContact.fullName").value("Nguyễn Thị Hà"))
                .andExpect(jsonPath("$.payload.primaryFamilyContact.address").value("Hà Nội"))
                .andExpect(jsonPath("$.payload.primaryFamilyContact.phone").value(primary.getFamilyMember().getUser().getPhone()));
    }

    @Test
    void primaryContactSurvivesHistoryUpdateAndNoRecordYet() throws Exception {
        relative(patient, "Primary relative", "Accepted", true);
        em.createQuery("delete from MedicalRecord r where r.patient = :patient").setParameter("patient", patient).executeUpdate();
        em.flush(); em.clear();
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.medicalRecordId").doesNotExist())
                .andExpect(jsonPath("$.payload.primaryFamilyContact.fullName").value("Primary relative"));
        mvc.perform(put(path()).with(authentication(auth(owner.getUser()))).contentType("application/json")
                        .content("{\"allergies\":\"Updated allergy\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.allergies").value("Updated allergy"))
                .andExpect(jsonPath("$.payload.primaryFamilyContact.fullName").value("Primary relative"));
    }

    @Test
    void primaryContactIsOmittedForFamilyReaders() throws Exception {
        relative(patient, "Private primary relative", "Accepted", true);
        FamilyLink reader = relative(patient, "Secondary reader", "Accepted", false);
        mvc.perform(get(path()).with(authentication(auth(reader.getFamilyMember().getUser()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.allergies").value("Penicillin"))
                .andExpect(jsonPath("$.payload.primaryFamilyContact").doesNotExist());
    }

    @Test
    void examiningDoctorRetainsContactWithoutProfileAccess() throws Exception {
        relative(patient, "Primary relative", "Accepted", true);
        Doctor examiner = doctor("Examining doctor", "Tim mạch");
        visit(examiner, day, "Completed", "Saved visit");
        mvc.perform(get("/api/v1/patients/" + patient.getPatientId()).with(authentication(auth(examiner.getUser()))))
                .andExpect(status().isForbidden());
        mvc.perform(get(path()).with(authentication(auth(examiner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.primaryFamilyContact.fullName").value("Primary relative"));
    }

    @Test
    void ambiguousOrMissingPrimaryLeavesContactEmpty() throws Exception {
        patient.setEmergencyContact("Legacy person. Điện thoại: 0900000102");
        relative(patient, "Secondary relative", "Accepted", false);
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.primaryFamilyContact").doesNotExist());
        relative(patient, "Primary one", "Accepted", true);
        relative(patient, "Primary two", "Accepted", true);
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.primaryFamilyContact").doesNotExist());
    }

    @Test
    void primaryContactChangesOnFreshReadAfterReassignmentOrRemoval() throws Exception {
        FamilyLink first = relative(patient, "Former primary", "Accepted", true);
        FamilyLink second = relative(patient, "Current primary", "Accepted", false);
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.primaryFamilyContact.fullName").value("Former primary"));
        org.assertj.core.api.Assertions.assertThat(exportedContact()).contains("Former primary");
        first.setPrimaryContact(false); second.setPrimaryContact(true);
        em.flush(); em.clear();
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.primaryFamilyContact.fullName").value("Current primary"));
        org.assertj.core.api.Assertions.assertThat(exportedContact()).contains("Current primary").doesNotContain("Former primary");
        em.remove(em.find(FamilyLink.class, second.getFamilyLinkId()));
        em.flush(); em.clear();
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.primaryFamilyContact").doesNotExist());
        org.assertj.core.api.Assertions.assertThat(exportedContact()).doesNotContain("Former primary", "Current primary", "Hà Nội");
    }

    private String exportedContact() throws Exception {
        byte[] pdf = mvc.perform(get(path() + ".pdf").with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        try (var document = org.apache.pdfbox.Loader.loadPDF(pdf)) {
            String text = new org.apache.pdfbox.text.PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            return text.substring(text.indexOf("11. Họ tên"), text.indexOf("12. Đến khám"));
        }
    }

    private FamilyLink relative(Patient linkedPatient, String name, String status, boolean primary) {
        FamilyMember family = new FamilyMember();
        family.setUser(user(UserRole.FAMILY_MEMBER, name)); family.setAddress("Hà Nội"); em.persist(family);
        FamilyLink link = new FamilyLink();
        link.setPatient(linkedPatient); link.setFamilyMember(family); link.setRelationship("Con");
        link.setRequestedBy(family.getUser().getUserId()); link.setStatus(status); link.setPrimaryContact(primary);
        link.setRequestedAt(day); em.persist(link);
        return link;
    }

    @Test
    void blankContactPartsAreOmittedRatherThanFilledFromPatient() throws Exception {
        FamilyLink link = relative(patient, "Partial relative", "Accepted", true);
        link.getFamilyMember().setAddress("  ");
        link.getFamilyMember().getUser().setPhone("  ");
        em.flush(); em.clear();
        mvc.perform(get(path()).with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.primaryFamilyContact.fullName").value("Partial relative"))
                .andExpect(jsonPath("$.payload.primaryFamilyContact", org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasKey("address"))))
                .andExpect(jsonPath("$.payload.primaryFamilyContact", org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasKey("phone"))));
    }

    @Test
    void firstConditionCreationAndUpdateAreVisibleInFreshRecordAndPdf() throws Exception {
        Patient first = Patient.builder().userId(user(UserRole.ELDERLY, "New Patient").getUserId())
                .patientCode("REC-FIRST").responsibleDoctorId(owner.getDoctorId())
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Male").status("Active").build();
        em.persist(first);
        String base = "/api/v1/patients/" + first.getPatientId();
        mvc.perform(post(base + "/chronic-conditions").with(authentication(auth(owner.getUser())))
                        .contentType("application/json")
                        .content("{\"conditionName\":\"New saved condition\",\"diagnosedDate\":\"2020-01-01\",\"severity\":\"Moderate\"}"))
                .andExpect(status().isCreated());
        ChronicCondition condition = em.createQuery("select c from ChronicCondition c where c.medicalRecord.patient.patientId = :id", ChronicCondition.class)
                .setParameter("id", first.getPatientId()).getSingleResult();
        mvc.perform(put("/api/v1/chronic-conditions/" + condition.getConditionId()).with(authentication(auth(owner.getUser())))
                        .contentType("application/json")
                        .content("{\"conditionName\":\"New saved condition\",\"diagnosedDate\":null,\"severity\":\"Moderate\",\"notes\":\"Latest saved note\",\"status\":\"Resolved\"}"))
                .andExpect(status().isOk());
        mvc.perform(get(base + "/medical-record").with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload.chronicConditions[0].status").value("Resolved"))
                .andExpect(jsonPath("$.payload.chronicConditions[0].severity").value("Moderate"));
        byte[] pdf = mvc.perform(get(base + "/medical-record.pdf").with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        try (var document = org.apache.pdfbox.Loader.loadPDF(pdf)) {
            String text = new org.apache.pdfbox.text.PDFTextStripper().getText(document);
            org.assertj.core.api.Assertions.assertThat(text)
                    .contains("New saved condition", "Latest saved note", "Đã ổn định", "Vừa");
        }
    }

    @Test
    void pdfEndpointEnforcesDoctorAndPatientAccessWithRealSecurity() throws Exception {
        Doctor examiner = doctor("Examining Doctor", "Tim mạch");
        Doctor stranger = doctor("Unrelated Doctor", "Other specialty");
        visit(examiner, day, "Completed", "Saved history");
        mvc.perform(get(path() + ".pdf").with(authentication(auth(owner.getUser()))))
                .andExpect(status().isOk()).andExpect(content().contentType("application/pdf"));
        mvc.perform(get(path() + ".pdf").with(authentication(auth(examiner.getUser()))))
                .andExpect(status().isOk());
        mvc.perform(get(path() + ".pdf").with(authentication(auth(stranger.getUser()))))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get(path() + ".pdf").with(authentication(auth(user(UserRole.FAMILY_MEMBER, "Relative")))))
                .andExpect(status().isForbidden());
        mvc.perform(get(path() + ".pdf"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mvc.perform(get("/api/v1/patients/999999/medical-record.pdf").with(authentication(auth(owner.getUser()))))
                .andExpect(status().isNotFound());
    }

    private VitalReading examReading(Appointment appointment, LocalDateTime measuredAt, Integer heartRate, String spo2) {
        VitalReading reading = new VitalReading();
        reading.setPatient(patient);
        if (appointment != null) {
            reading.setAppointmentId(appointment.getAppointmentId());
            reading.setRecordedBy(owner.getUser());
        }
        reading.setHeartRate(heartRate);
        reading.setSpo2(new BigDecimal(spo2));
        reading.setMeasuredAt(measuredAt);
        em.persist(reading);
        return reading;
    }

    private Appointment visit(Doctor doctor, LocalDateTime start, String status, String symptoms) {
        Appointment a = new Appointment();
        a.setPatient(patient); a.setDoctor(doctor); a.setScheduledStart(start); a.setScheduledEnd(start.plusMinutes(30));
        a.setStatus(status); a.setCheckInTime(start.minusMinutes(15)); a.setReason("Saved visit reason");
        a.setSymptoms(symptoms); a.setFindings("Saved findings"); a.setDiagnosis("Saved diagnosis");
        a.setConclusion("Saved conclusion"); a.setAdvice("Saved advice"); a.setSuggestedReexamDate(start.toLocalDate().plusDays(14));
        em.persist(a);
        return a;
    }

    private Doctor doctor(String name, String specialty) {
        Doctor d = new Doctor();
        d.setUser(user(UserRole.DOCTOR, name)); d.setSpecialty(specialty); d.setLicenseNumber("REC-" + account);
        d.setQualification("Doctor"); d.setYearsOfExperience(10); d.setRoom("P.101");
        em.persist(d);
        return d;
    }

    private User user(UserRole role, String name) {
        int id = account++;
        User u = new User();
        u.setFullName(name); u.setPhone("099" + String.format("%07d", id)); u.setCccd(String.format("%012d", id));
        u.setPasswordHash("test-hash"); u.setRole(role); u.setStatus(UserStatus.Active);
        em.persist(u);
        return u;
    }

    private UsernamePasswordAuthenticationToken auth(User user) {
        return new UsernamePasswordAuthenticationToken(new AuthenticatedUser(user.getUserId(), user.getFullName(), user.getRole()),
                null, List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())));
    }
}
