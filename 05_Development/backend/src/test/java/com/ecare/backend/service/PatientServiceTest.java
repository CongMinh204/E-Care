package com.ecare.backend.service;

import com.ecare.backend.dto.patient.PatientProfileResponse;
import com.ecare.backend.dto.patient.PatientSummaryResponse;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PatientServiceTest {

    @Mock
    private PatientRepository patientRepository;
    @Mock
    private DoctorRepository doctorRepository;
    @Mock
    private FamilyLinkRepository familyLinkRepository;
    @Mock
    private AppointmentRepository appointmentRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditLogService auditLogService;

    private PatientService patientService;

    @BeforeEach
    void setUp() {
        PatientAccessService accessService = new PatientAccessService(
                patientRepository, doctorRepository, familyLinkRepository, appointmentRepository);
        patientService = new PatientService(
                patientRepository, accessService, userRepository, doctorRepository, familyLinkRepository, auditLogService);
    }

    @Test
    void staffListsAllPatientsWithSearchAndStatusFilter() {
        Patient p1 = samplePatient(1, 101, 10, "PT-001", "Active");
        Patient p2 = samplePatient(2, 102, 20, "PT-002", "Inactive");
        User u1 = sampleUser(101, "Nguyen Van A", "0901111111", "a@ecare.vn");
        User u2 = sampleUser(102, "Tran Thi B", "0902222222", "b@ecare.vn");

        when(patientRepository.findAll()).thenReturn(List.of(p1, p2));
        when(userRepository.findAllById(anyList())).thenReturn(List.of(u1, u2));

        CurrentActor staff = new CurrentActor(500, "Staff", "127.0.0.1");
        List<PatientSummaryResponse> result = patientService.listPatients(staff, "nguyen", "Active");

        assertThat(result).hasSize(1);
        assertThat(result.getFirst().patientCode()).isEqualTo("PT-001");
        assertThat(result.getFirst().fullName()).isEqualTo("Nguyen Van A");
    }

    @Test
    void doctorListsOnlyAssignedPatients() {
        Patient p1 = samplePatient(1, 101, 10, "PT-001", "Active");
        User u1 = sampleUser(101, "Nguyen Van A", "0901111111", "a@ecare.vn");

        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(patientRepository.findByResponsibleDoctorId(10)).thenReturn(List.of(p1));
        when(userRepository.findAllById(anyList())).thenReturn(List.of(u1));

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        List<PatientSummaryResponse> result = patientService.listPatients(doctor, null, null);

        assertThat(result).hasSize(1);
        assertThat(result.getFirst().responsibleDoctorId()).isEqualTo(10);
    }

    @Test
    void elderlyCannotListAllPatients() {
        CurrentActor elderly = new CurrentActor(101, "Elderly", "127.0.0.1");

        assertThatThrownBy(() -> patientService.listPatients(elderly, null, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void acceptedFamilyMemberCanViewPatientProfileAndLogsAudit() {
        Patient patient = samplePatient(1, 101, 10, "PT-001", "Active");
        User user = sampleUser(101, "Nguyen Van A", "0901111111", "a@ecare.vn");
        user.setCccd("012345678901");

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(familyLinkRepository.hasAcceptedFamilyLink(201, 1)).thenReturn(true);
        when(userRepository.findById(101)).thenReturn(Optional.of(user));
        when(doctorRepository.findDoctorFullName(10)).thenReturn(Optional.of("Dr. Minh"));
        when(familyLinkRepository.countAcceptedFamilyMembers(1)).thenReturn(2L);

        CurrentActor family = new CurrentActor(201, "Family Member", "10.0.0.5");
        PatientProfileResponse profile = patientService.getPatientProfile(family, 1);

        assertThat(profile.patientCode()).isEqualTo("PT-001");
        assertThat(profile.responsibleDoctorName()).isEqualTo("Dr. Minh");
        assertThat(profile.linkedFamilyCount()).isEqualTo(2);
        assertThat(profile.cccd()).isEqualTo("012345678901");
        verify(auditLogService).record(
                eq(201), eq("VIEW_PATIENT_PROFILE"), eq("Patient"), eq(1L), eq("Viewed patient profile"), eq("10.0.0.5"));
    }

    @Test
    void unlinkedFamilyMemberIsForbiddenFromViewingProfile() {
        Patient patient = samplePatient(1, 101, 10, "PT-001", "Active");

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(familyLinkRepository.hasAcceptedFamilyLink(202, 1)).thenReturn(false);

        CurrentActor unlinkedFamily = new CurrentActor(202, "Family Member", "10.0.0.5");

        assertThatThrownBy(() -> patientService.getPatientProfile(unlinkedFamily, 1))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void nonResponsibleDoctorIsForbiddenFromViewingProfile() {
        Patient patient = samplePatient(1, 101, 10, "PT-001", "Active");

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));

        CurrentActor otherDoctor = new CurrentActor(301, "Doctor", "127.0.0.1");

        assertThatThrownBy(() -> patientService.getPatientProfile(otherDoctor, 1))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    private Patient samplePatient(int id, int userId, int doctorId, String code, String status) {
        return Patient.builder()
                .patientId(id)
                .userId(userId)
                .responsibleDoctorId(doctorId)
                .patientCode(code)
                .dateOfBirth(LocalDate.of(1950, 5, 10))
                .gender("Male")
                .status(status)
                .build();
    }

    private User sampleUser(int id, String name, String phone, String email) {
        User user = new User();
        user.setUserId(id);
        user.setFullName(name);
        user.setPhone(phone);
        user.setEmail(email);
        return user;
    }
}
