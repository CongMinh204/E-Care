package com.ecare.backend.scheduler;

import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDate;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ReexamReminderSchedulerTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 13);

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private FamilyLinkRepository familyLinkRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private UserRepository userRepository;

    private ReexamReminderScheduler scheduler;
    private Appointment visit;
    private User patientUser;
    private User familyUser;

    @BeforeEach
    void setUp() {
        scheduler = new ReexamReminderScheduler(appointmentRepository, familyLinkRepository, notificationRepository,
                userRepository);
        User doctorUser = new User();
        doctorUser.setFullName("Trần Minh Quân");
        Doctor doctor = new Doctor();
        doctor.setUser(doctorUser);
        Patient patient = new Patient();
        patient.setPatientId(1);
        patient.setUserId(6);
        patient.setPatientCode("SAMPLE-P0001");
        visit = new Appointment();
        visit.setAppointmentId(27);
        visit.setPatient(patient);
        visit.setDoctor(doctor);
        visit.setScheduledStart(TODAY.minusDays(30).atTime(9, 0));
        visit.setStatus("Completed");
        patientUser = new User();
        patientUser.setUserId(6);
        patientUser.setFullName("Nguyễn Thị Lan");
        familyUser = new User();
        familyUser.setUserId(7);
        when(appointmentRepository.findReexamsDue(TODAY, TODAY.plusDays(7))).thenReturn(List.of(visit));
        when(userRepository.findById(6)).thenReturn(Optional.of(patientUser));
        when(familyLinkRepository.findAcceptedFamilyMemberUsers(1)).thenReturn(List.of(familyUser));
    }

    @Test
    void aWeekBeforeThePatientAndFamilyAreAskedToBook() {
        visit.setSuggestedReexamDate(TODAY.plusDays(7));

        scheduler.remindAt(TODAY);

        ArgumentCaptor<Notification> sent = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, times(2)).save(sent.capture());
        assertThat(sent.getAllValues()).extracting(n -> n.getRecipientUser().getUserId()).containsExactly(6, 7);
        assertThat(sent.getAllValues()).allSatisfy(n -> {
            assertThat(n.getNotificationType()).isEqualTo(ReexamReminderScheduler.TYPE_FIRST);
            assertThat(n.getReferenceId()).isEqualTo(27L);
            assertThat(n.getContent()).contains("20/12/2026", "còn 7 ngày");
        });
        assertThat(sent.getAllValues().get(1).getContent()).contains("Nguyễn Thị Lan");
    }

    @Test
    void theDayBeforeIsTheLastReminder() {
        visit.setSuggestedReexamDate(TODAY.plusDays(1));

        scheduler.remindAt(TODAY);

        ArgumentCaptor<Notification> sent = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, times(2)).save(sent.capture());
        assertThat(sent.getValue().getNotificationType()).isEqualTo(ReexamReminderScheduler.TYPE_LAST);
        assertThat(sent.getValue().getContent()).contains("ngày mai");
    }

    @Test
    void noReminderWhenTheReexamIsAlreadyBooked() {
        visit.setSuggestedReexamDate(TODAY.plusDays(3));
        when(appointmentRepository.hasVisitAfter(1, visit.getScheduledStart())).thenReturn(true);

        scheduler.remindAt(TODAY);

        verify(notificationRepository, never()).save(any());
    }

    @Test
    void aReminderIsSentOnlyOnce() {
        visit.setSuggestedReexamDate(TODAY.plusDays(5));
        when(notificationRepository.existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
                anyInt(), anyString(), anyString(), anyLong())).thenReturn(true);

        scheduler.remindAt(TODAY);

        verify(notificationRepository, never()).save(any());
        verify(notificationRepository).existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
                eq(6), eq(ReexamReminderScheduler.TYPE_FIRST), eq("Appointment"), eq(27L));
    }
}
