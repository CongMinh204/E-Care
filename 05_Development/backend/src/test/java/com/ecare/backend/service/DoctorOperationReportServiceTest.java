package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.report.AssignableDoctorResponse;
import com.ecare.backend.dto.report.DoctorOperationReportResponse;
import com.ecare.backend.dto.report.DoctorPatientsResponse;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class DoctorOperationReportServiceTest {

    private DoctorRepository doctorRepository;
    private PatientRepository patientRepository;
    private AppointmentRepository appointmentRepository;
    private UserRepository userRepository;
    private DoctorOperationReportService service;

    @BeforeEach
    void setUp() {
        doctorRepository = mock(DoctorRepository.class);
        patientRepository = mock(PatientRepository.class);
        appointmentRepository = mock(AppointmentRepository.class);
        userRepository = mock(UserRepository.class);
        service = new DoctorOperationReportService(doctorRepository, patientRepository, appointmentRepository,
                userRepository);
    }

    private Doctor doctor(int id, String name, UserStatus status) {
        User user = new User();
        user.setFullName(name);
        user.setStatus(status);
        Doctor doctor = new Doctor();
        doctor.setDoctorId(id);
        doctor.setUser(user);
        doctor.setSpecialty("Noi");
        doctor.setRoom("101");
        return doctor;
    }

    private Patient patient(int id, int userId, String status, int doctorId) {
        return Patient.builder().patientId(id).userId(userId).patientCode("P" + id)
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Female").status(status)
                .responsibleDoctorId(doctorId).build();
    }

    private User user(int id, String name, String phone) {
        User user = new User();
        user.setUserId(id);
        user.setFullName(name);
        user.setPhone(phone);
        return user;
    }

    @Test
    void assignableDoctorsCountOnlyActivePatients() {
        when(doctorRepository.findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus.Active)).thenReturn(List.of(
                doctor(1, "BS. A", UserStatus.Active), doctor(2, "BS. B", UserStatus.Active)));
        when(patientRepository.countActiveByResponsibleDoctor()).thenReturn(List.<Object[]>of(new Object[] {1, 2L}));

        List<AssignableDoctorResponse> doctors = service.listAssignableDoctors();

        assertThat(doctors.get(0).managedPatients()).isEqualTo(2);
        assertThat(doctors.get(1).managedPatients()).isZero();
    }

    @Test
    void reportCountsManagedPatientsAndVisitsPerDoctor() {
        when(doctorRepository.findAll()).thenReturn(List.of(
                doctor(1, "BS. A", UserStatus.Active), doctor(2, "BS. B", UserStatus.Locked)));
        when(patientRepository.countByResponsibleDoctor()).thenReturn(List.<Object[]>of(new Object[] {1, 3L}));
        when(appointmentRepository.countByDoctorAndStatus(any(), any())).thenReturn(List.of(
                new Object[] {1, "Completed", 5L, 4L},
                new Object[] {1, "Cancelled", 2L, 2L},
                new Object[] {1, "NoShow", 1L, 1L},
                new Object[] {2, "Completed", 3L, 3L}));
        when(appointmentRepository.countExaminedPatients(any(), any())).thenReturn(6L);

        DoctorOperationReportResponse report = service.getReport(null, null, null);

        assertThat(report.doctors()).hasSize(2);
        DoctorOperationReportResponse.DoctorRow a = report.doctors().get(0);
        assertThat(a.managedPatients()).isEqualTo(3);
        assertThat(a.completedVisits()).isEqualTo(5);
        assertThat(a.examinedPatients()).isEqualTo(4);
        assertThat(a.cancelledVisits()).isEqualTo(2);
        assertThat(a.noShowVisits()).isEqualTo(1);
        assertThat(a.active()).isTrue();
        assertThat(report.doctors().get(1).active()).isFalse();
        assertThat(report.totals().completedVisits()).isEqualTo(8);
        // A patient seen by two doctors is counted once in the total.
        assertThat(report.totals().examinedPatients()).isEqualTo(6);
        assertThat(report.toDate()).isEqualTo(LocalDate.now());
        assertThat(report.fromDate()).isEqualTo(LocalDate.now().minusDays(29));
    }

    @Test
    void reportFilteredByDoctorKeepsOnlyThatDoctor() {
        when(doctorRepository.existsById(2)).thenReturn(true);
        when(doctorRepository.findAll()).thenReturn(List.of(
                doctor(1, "BS. A", UserStatus.Active), doctor(2, "BS. B", UserStatus.Active)));
        when(patientRepository.countByResponsibleDoctor()).thenReturn(List.of());
        when(appointmentRepository.countByDoctorAndStatus(any(), any())).thenReturn(List.of());

        DoctorOperationReportResponse report = service.getReport(2, null, null);

        assertThat(report.doctors()).extracting("doctorId").containsExactly(2);
    }

    @Test
    void reportRejectsUnknownDoctorAndReversedDates() {
        when(doctorRepository.existsById(9)).thenReturn(false);
        assertThatThrownBy(() -> service.getReport(9, null, null)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.getReport(null, LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 1)))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void patientListHasCountsVisitsAndSearch() {
        when(doctorRepository.findById(1)).thenReturn(Optional.of(doctor(1, "BS. A", UserStatus.Active)));
        when(patientRepository.findByResponsibleDoctorId(1)).thenReturn(List.of(
                patient(10, 100, "Active", 1), patient(11, 101, "Inactive", 1)));
        when(userRepository.findAllById(any())).thenReturn(List.of(
                user(100, "Nguyễn Thị Lan", "0900000002"), user(101, "Trần Văn Bình", "0912345678")));
        LocalDateTime now = LocalDateTime.now();
        when(appointmentRepository.findLastCompletedStarts(any())).thenReturn(
                List.<Object[]>of(new Object[] {10, now.minusDays(5)}));
        when(appointmentRepository.findNextBookedStarts(any(), any())).thenReturn(List.of(
                new Object[] {10, now.plusDays(3)}, new Object[] {11, now.plusDays(30)}));

        DoctorPatientsResponse all = service.getDoctorPatients(1, null);

        assertThat(all.managedPatients()).isEqualTo(2);
        assertThat(all.followedPatients()).isEqualTo(1);
        assertThat(all.inactivePatients()).isEqualTo(1);
        assertThat(all.upcomingPatients()).isEqualTo(1); // only the visit in 3 days is within 14 days
        assertThat(all.patients()).hasSize(2);

        // The search ignores accents and spaces, and also matches the phone number.
        assertThat(service.getDoctorPatients(1, "nguyen thi").patients()).hasSize(1);
        assertThat(service.getDoctorPatients(1, "0912").patients()).extracting("patientId").containsExactly(11);
        assertThat(service.getDoctorPatients(1, "zzz").patients()).isEmpty();
    }

    @Test
    void patientListOfUnknownDoctorFails() {
        when(doctorRepository.findById(5)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getDoctorPatients(5, null)).isInstanceOf(ApiException.class);
    }
}
