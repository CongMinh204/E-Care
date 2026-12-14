package com.ecare.backend.controller;

import com.ecare.backend.entity.*;
import com.jayway.jsonpath.JsonPath;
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
import java.util.List;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:doctor-patient-api;MODE=MSSQLServer;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "ecare.serial.enabled=false"
})
@Transactional
@DirtiesContext
class DoctorPatientApiIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private EntityManager entityManager;
    private MockMvc mvc;
    private int nextPhone = 8000000;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void remindersReachOnlyThePatientAndNeverChangeAppointments() throws Exception {
        var doctor = doctor();
        var other = doctor();
        var recipient = user(UserRole.ELDERLY);
        var patient = Patient.builder().userId(recipient.getUserId()).responsibleDoctorId(doctor.getDoctorId())
                .patientCode("REMIND-01").gender("Other").status("Active")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).build();
        entityManager.persist(patient);
        var date = LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1);
        var start = date.atTime(9, 30);
        var booking = visit(patient, doctor, start, "Booked", false);
        String path = "/api/v1/doctor/patients/" + patient.getPatientId() + "/appointment-reminders";
        String body = """
                {"date":"%s","bookedAt":"%s","note":"  Bác nhớ mang theo đơn thuốc cũ.  "}
                """.formatted(date, start);
        mvc.perform(post(path).with(authentication(auth(other))).contentType("application/json").content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post(path).with(authentication(auth(doctor))).contentType("application/json").content("""
                        {"note":"%s"}
                        """.formatted("x".repeat(161))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.date").exists())
                .andExpect(jsonPath("$.fieldErrors.note").exists());
        mvc.perform(post(path).with(authentication(auth(doctor))).contentType("application/json")
                        .content(body.replace("09:30", "10:00")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REMINDER_BOOKING_CHANGED"));
        mvc.perform(post(path).with(authentication(auth(doctor))).contentType("application/json").content(body))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.payload.referenceId").value(booking.getAppointmentId()))
                .andExpect(jsonPath("$.payload.notificationType").value("APPOINTMENT_REMINDER"));
        var principal = new AuthenticatedUser(recipient.getUserId(), recipient.getFullName(), UserRole.ELDERLY);
        var receiver = new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_ELDERLY")));
        var day = date.format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        mvc.perform(get("/api/v1/notifications?limit=20").with(authentication(receiver)))
                .andExpect(jsonPath("$.payload.unreadCount").value(1))
                .andExpect(jsonPath("$.payload.items[0].title").value("Nhắc lịch khám"))
                .andExpect(jsonPath("$.payload.items[0].content")
                        .value("Bác nhớ đến khám lúc 09:30 ngày " + day + " nhé. Bác nhớ mang theo đơn thuốc cũ."));
        mvc.perform(get("/api/v1/notifications").with(authentication(auth(doctor))))
                .andExpect(jsonPath("$.payload.items").isEmpty());
        entityManager.refresh(booking);
        org.junit.jupiter.api.Assertions.assertEquals("Booked", booking.getStatus());
        org.junit.jupiter.api.Assertions.assertEquals(start, booking.getScheduledStart());

        booking.setStatus("Cancelled");
        visit(patient, doctor, start.minusDays(3), "Completed", true);
        mvc.perform(post(path).with(authentication(auth(doctor))).contentType("application/json").content(body))
                .andExpect(status().isConflict());
        String suggestion = """
                {"date":"%s"}
                """;
        mvc.perform(post(path).with(authentication(auth(doctor))).contentType("application/json")
                        .content(suggestion.formatted(date.minusDays(2))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("REMINDER_DATE_PAST"));
        mvc.perform(post(path).with(authentication(auth(doctor))).contentType("application/json")
                        .content(suggestion.formatted(date)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.payload.title").value("Nhắc tái khám"))
                .andExpect(jsonPath("$.payload.referenceId").doesNotExist())
                .andExpect(jsonPath("$.payload.content")
                        .value("Bác sĩ đề nghị bác tái khám ngày " + day + ". Bác nhớ đặt lịch trước khi đến nhé."));
        org.junit.jupiter.api.Assertions.assertEquals(2L,
                entityManager.createQuery("select count(a) from Appointment a where a.patient = :patient", Long.class)
                        .setParameter("patient", patient).getSingleResult());
    }

    @Test
    void dailyReviewFollowsTheResponsibleDoctorAndRejectsStaleWrites() throws Exception {
        var owner = doctor();
        var examiner = doctor();
        var patient = Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(owner.getDoctorId()).patientCode("REVIEW-01")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entityManager.persist(patient);
        var start = LocalDate.of(2025, 1, 2).atTime(9, 0);
        var visit = visit(patient, examiner, start, "Booked", true);
        String list = "/api/v1/doctor/patients";
        String path = list + "/" + patient.getPatientId() + "/review";
        String create = """
                {"appointmentId":%d,"note":"Follow up"}
                """.formatted(visit.getAppointmentId());
        mvc.perform(put(path).with(authentication(auth(owner))).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.appointmentId").exists());
        mvc.perform(put(path).with(authentication(auth(owner))).contentType("application/json").content(create))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REVIEW_VISIT_CHANGED"));
        visit.setStatus("Completed");
        var result = mvc.perform(put(path).with(authentication(auth(owner))).contentType("application/json").content(create))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.payload.version").value(0))
                .andExpect(jsonPath("$.payload.pinnedAt").exists()).andReturn();
        Number id = JsonPath.read(result.getResponse().getContentAsString(), "$.payload.reviewId");
        mvc.perform(get(list).with(authentication(auth(owner))))
                .andExpect(jsonPath("$.payload[0].review.note").value("Follow up"))
                .andExpect(jsonPath("$.payload[0].lastCompletedAppointmentId").value(visit.getAppointmentId()));
        mvc.perform(put(path).with(authentication(auth(owner))).contentType("application/json").content(create))
                .andExpect(status().isConflict());
        visit(patient, owner, start.plusDays(1), "Completed", true);
        String edit = """
                {"appointmentId":%d,"reviewId":%d,"version":0,"note":"Edited"}
                """.formatted(visit.getAppointmentId(), id);
        mvc.perform(put(path).with(authentication(auth(owner))).contentType("application/json").content(edit))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.note").value("Edited"))
                .andExpect(jsonPath("$.payload.version").value(1));
        String reference = """
                {"reviewId":%d,"version":%d}
                """;
        mvc.perform(post(path + "/complete").with(authentication(auth(owner))).contentType("application/json")
                        .content(reference.formatted(id, 1)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.completedAt").exists());
        mvc.perform(delete(path + "?reviewId=" + id + "&version=1").with(authentication(auth(owner))))
                .andExpect(status().isConflict());
        mvc.perform(post(path + "/reopen").with(authentication(auth(owner))).contentType("application/json")
                        .content(reference.formatted(id, 2)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.completedAt").doesNotExist());
        patient.setResponsibleDoctorId(examiner.getDoctorId());
        entityManager.flush();
        mvc.perform(get(list).with(authentication(auth(examiner))))
                .andExpect(jsonPath("$.payload[0].review").doesNotExist());
        mvc.perform(delete(path + "?reviewId=" + id + "&version=3").with(authentication(auth(owner))))
                .andExpect(status().isForbidden());
        patient.setResponsibleDoctorId(owner.getDoctorId());
        mvc.perform(delete(path + "?reviewId=" + id + "&version=3").with(authentication(auth(owner))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));
        mvc.perform(get(list).with(authentication(auth(owner))))
                .andExpect(jsonPath("$.payload[0].review").doesNotExist());
    }

    @Test
    void yesterdayDoesNotBlockANewPinOrAcceptLateCompletion() throws Exception {
        var owner = doctor();
        var patient = Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(owner.getDoctorId()).patientCode("REVIEW-02")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entityManager.persist(patient);
        var yesterday = LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).minusDays(1);
        var visit = visit(patient, owner, yesterday.atTime(9, 0), "Completed", true);
        var previous = new PatientReview();
        previous.setPatientId(patient.getPatientId());
        previous.setDoctorId(owner.getDoctorId());
        previous.setAppointment(visit);
        previous.setReviewDate(yesterday);
        previous.setPinnedAt(yesterday.atTime(23, 59));
        entityManager.persist(previous);
        entityManager.flush();

        String list = "/api/v1/doctor/patients";
        String path = list + "/" + patient.getPatientId() + "/review";
        mvc.perform(get(list).with(authentication(auth(owner))))
                .andExpect(jsonPath("$.payload[0].review").doesNotExist());
        mvc.perform(put(path).with(authentication(auth(owner))).contentType("application/json")
                        .content("""
                                {"appointmentId":%d}
                                """.formatted(visit.getAppointmentId())))
                .andExpect(status().isCreated());
        mvc.perform(post(path + "/complete").with(authentication(auth(owner))).contentType("application/json")
                        .content("""
                                {"reviewId":%d,"version":0}
                                """.formatted(previous.getReviewId())))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REVIEW_CHANGED"));
        mvc.perform(get(list).with(authentication(auth(owner))))
                .andExpect(jsonPath("$.payload[0].review.pinnedAt").exists())
                .andExpect(jsonPath("$.payload[0].review.completedAt").doesNotExist());
    }

    @Test
    void onlyCheckedInBookingsWithThisDoctorTodayAreWaiting() throws Exception {
        Doctor doctor = doctor();
        Doctor other = doctor();
        Patient patient = Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(doctor.getDoctorId()).patientCode("QUEUE-P001")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Active").build();
        entityManager.persist(patient);
        var morning = LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).atTime(8, 0);
        var booking = visit(patient, doctor, morning, "Booked", false);
        visit(patient, other, morning.minusHours(1), "Booked", true);
        visit(patient, doctor, morning.plusDays(1), "Booked", true);
        visit(patient, doctor, morning.minusHours(2), "Completed", true);
        visit(patient, doctor, morning.minusHours(3), "Cancelled", true);
        String path = "/api/v1/doctor/patients";
        mvc.perform(get(path).with(authentication(auth(other))))
                .andExpect(jsonPath("$.payload").isEmpty());
        mvc.perform(get(path).with(authentication(auth(doctor))))
                .andExpect(jsonPath("$.payload[0].hasBookedToday").value(true))
                .andExpect(jsonPath("$.payload[0].waitingScheduledAt").doesNotExist());
        booking.setCheckInTime(morning.minusMinutes(5));
        visit(patient, doctor, morning.plusHours(1), "Booked", true);
        for (String state : List.of("Open", "Open", "Acknowledged")) {
            Alert alert = new Alert();
            alert.setPatient(patient);
            alert.setAlertType("Vital Sign");
            alert.setSeverity("Warning");
            alert.setState(state);
            alert.setTitle("Queue test");
            alert.setOccurrenceCount(1);
            alert.setTriggeredAt(morning);
            entityManager.persist(alert);
        }
        entityManager.flush();
        mvc.perform(get(path).with(authentication(auth(doctor))))
                .andExpect(jsonPath("$.payload.length()").value(1))
                .andExpect(jsonPath("$.payload[0].hasOpenAlert").value(false))
                .andExpect(jsonPath("$.payload[0].hasAcknowledgedAlert").value(false))
                .andExpect(jsonPath("$.payload[0].waitingScheduledAt").value(morning.toLocalDate() + "T08:00:00"));
    }

    private Appointment visit(Patient patient, Doctor doctor, LocalDateTime start, String status, boolean arrived) {
        Appointment visit = new Appointment();
        visit.setPatient(patient);
        visit.setDoctor(doctor);
        visit.setScheduledStart(start);
        visit.setScheduledEnd(start.plusMinutes(30));
        visit.setStatus(status);
        if (arrived) visit.setCheckInTime(start);
        entityManager.persist(visit);
        return visit;
    }

    @Test
    void realSecurityControllerServiceAndDatabaseSupportTheEntireSavedAlertFlow() throws Exception {
        Doctor doctor = doctor();
        Doctor otherDoctor = doctor();
        Patient patient = Patient.builder().userId(user(UserRole.ELDERLY).getUserId())
                .responsibleDoctorId(doctor.getDoctorId()).patientCode("API-P001")
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Other").status("Inactive").build();
        entityManager.persist(patient);
        Alert alert = new Alert();
        alert.setPatient(patient);
        alert.setAlertType("Vital Sign");
        alert.setSeverity("Critical");
        alert.setState("Open");
        alert.setTitle("Test saved alert");
        alert.setOccurrenceCount(5);
        alert.setTriggeredAt(LocalDateTime.of(2026, 12, 12, 8, 0));
        entityManager.persist(alert);
        entityManager.flush();
        var actor = auth(doctor);
        String path = "/api/v1/doctor/patients/" + patient.getPatientId() + "/alerts/" + alert.getId();

        mvc.perform(get("/api/v1/doctor/patients").with(authentication(actor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payload[0].patientCode").value("API-P001"))
                .andExpect(jsonPath("$.payload[0].hasCriticalAlert").value(false))
                .andExpect(jsonPath("$.payload[0].lastCompletedAt").doesNotExist());
        mvc.perform(get(path).with(authentication(auth(otherDoctor))))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(post(path + "/acknowledge").with(authentication(actor)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.state").value("Acknowledged"));
        mvc.perform(post(path + "/resolve").with(authentication(actor))
                        .contentType("application/json").content("{\"note\":\"  Followed up  \"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.state").value("Resolved"))
                .andExpect(jsonPath("$.payload.resolutionNote").value("Followed up"));
        mvc.perform(get("/api/v1/doctor/patients").with(authentication(actor)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload[0].hasCriticalAlert").value(false))
                .andExpect(jsonPath("$.payload[0].hasOpenAlert").value(false))
                .andExpect(jsonPath("$.payload[0].hasAcknowledgedAlert").value(false));
        mvc.perform(get(path).with(authentication(actor)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.payload.state").value("Resolved"));
        mvc.perform(post(path + "/resolve").with(authentication(actor))
                        .contentType("application/json").content("{\"note\":\"Overwrite\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    private User user(UserRole role) {
        User user = new User();
        user.setFullName("API test " + nextPhone);
        user.setPhone("090" + nextPhone++);
        user.setCccd("00" + user.getPhone());
        user.setRole(role);
        user.setStatus(UserStatus.Active);
        user.setPasswordHash("unused-test-hash");
        entityManager.persist(user);
        return user;
    }

    private Doctor doctor() {
        Doctor doctor = new Doctor();
        doctor.setUser(user(UserRole.DOCTOR));
        doctor.setSpecialty("Geriatrics");
        doctor.setLicenseNumber("API-LIC-" + nextPhone++);
        doctor.setQualification("MD");
        doctor.setYearsOfExperience(5);
        doctor.setRoom("101");
        entityManager.persist(doctor);
        return doctor;
    }

    private UsernamePasswordAuthenticationToken auth(Doctor doctor) {
        var principal = new AuthenticatedUser(doctor.getUser().getUserId(), "API Doctor", UserRole.DOCTOR);
        return new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_DOCTOR")));
    }
}
