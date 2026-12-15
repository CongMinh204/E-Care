package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.patient.AssignDoctorRequest;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.PatientRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class DoctorAssignmentServiceTest {

    private DoctorRepository doctorRepository;
    private PatientRepository patientRepository;
    private AuditLogService auditLogService;
    private DoctorAssignmentService service;

    @BeforeEach
    void setUp() {
        doctorRepository = mock(DoctorRepository.class);
        patientRepository = mock(PatientRepository.class);
        auditLogService = mock(AuditLogService.class);
        service = new DoctorAssignmentService(doctorRepository, patientRepository, auditLogService);
    }

    private Doctor doctor(int id, UserStatus status) {
        User user = new User();
        user.setStatus(status);
        Doctor doctor = new Doctor();
        doctor.setDoctorId(id);
        doctor.setUser(user);
        return doctor;
    }

    private Patient patient(int id, int doctorId) {
        return Patient.builder().patientId(id).userId(id).patientCode("P" + id)
                .dateOfBirth(LocalDate.of(1950, 1, 1)).gender("Male").status("Active")
                .responsibleDoctorId(doctorId).build();
    }

    @Test
    void movesAllPatientsAndWritesAuditLog() {
        when(doctorRepository.findById(2)).thenReturn(Optional.of(doctor(2, UserStatus.Active)));
        Patient p1 = patient(10, 1);
        Patient p2 = patient(11, 3);
        when(patientRepository.findAllById(List.of(10, 11))).thenReturn(List.of(p1, p2));

        int moved = service.assign(7, new AssignDoctorRequest(List.of(10, 11), 2), "127.0.0.1");

        assertThat(moved).isEqualTo(2);
        assertThat(p1.getResponsibleDoctorId()).isEqualTo(2);
        assertThat(p2.getResponsibleDoctorId()).isEqualTo(2);
        verify(auditLogService, times(2)).record(eq(7), eq("RESPONSIBLE_DOCTOR_CHANGE"), eq("Patient"), anyLong(),
                org.mockito.ArgumentMatchers.<Integer>any(),
                anyString(), eq("127.0.0.1"));
    }

    @Test
    void lockedDoctorIsRefused() {
        when(doctorRepository.findById(2)).thenReturn(Optional.of(doctor(2, UserStatus.Locked)));
        assertThatThrownBy(() -> service.assign(7, new AssignDoctorRequest(List.of(10), 2), "ip"))
                .isInstanceOf(ApiException.class);
        verify(auditLogService, never()).record(any(), any(), any(), any(), any(), any());
    }

    @Test
    void patientAlreadyWithThatDoctorStopsTheWholeChange() {
        when(doctorRepository.findById(2)).thenReturn(Optional.of(doctor(2, UserStatus.Active)));
        Patient p1 = patient(10, 1);
        Patient p2 = patient(11, 2);
        when(patientRepository.findAllById(List.of(10, 11))).thenReturn(List.of(p1, p2));

        assertThatThrownBy(() -> service.assign(7, new AssignDoctorRequest(List.of(10, 11), 2), "ip"))
                .isInstanceOf(ApiException.class);
        assertThat(p1.getResponsibleDoctorId()).isEqualTo(1); // nothing changed
        verify(auditLogService, never()).record(any(), any(), any(), any(), any(), any());
    }

    @Test
    void missingPatientOrDoctorIsRefused() {
        when(doctorRepository.findById(2)).thenReturn(Optional.of(doctor(2, UserStatus.Active)));
        when(patientRepository.findAllById(List.of(10, 99))).thenReturn(List.of(patient(10, 1)));
        assertThatThrownBy(() -> service.assign(7, new AssignDoctorRequest(List.of(10, 99), 2), "ip"))
                .isInstanceOf(ApiException.class);

        when(doctorRepository.findById(5)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.assign(7, new AssignDoctorRequest(List.of(10), 5), "ip"))
                .isInstanceOf(ApiException.class);
    }
}
