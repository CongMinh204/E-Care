package com.ecare.backend.service;

import com.ecare.backend.dto.careplan.CarePlanResponse;
import com.ecare.backend.dto.careplan.CreateCarePlanRequest;
import com.ecare.backend.dto.careplan.UpdateCarePlanRequest;
import com.ecare.backend.entity.CarePlan;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CarePlanRepository;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.PatientRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CarePlanServiceTest {

    @Mock
    private CarePlanRepository carePlanRepository;
    @Mock
    private PatientRepository patientRepository;
    @Mock
    private DoctorRepository doctorRepository;
    @Mock
    private FamilyLinkRepository familyLinkRepository;
    @Mock
    private AppointmentRepository appointmentRepository;
    @Mock
    private AuditLogService auditLogService;

    private CarePlanService carePlanService;

    @BeforeEach
    void setUp() {
        PatientAccessService accessService = new PatientAccessService(
                patientRepository, doctorRepository, familyLinkRepository, appointmentRepository);
        carePlanService = new CarePlanService(
                carePlanRepository, accessService, doctorRepository, auditLogService);
    }

    @Test
    void responsibleDoctorCreatesAndClosesCarePlanAndRecordsAudit() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(doctorRepository.findDoctorFullName(10)).thenReturn(Optional.of("Dr. Minh"));
        when(carePlanRepository.save(any(CarePlan.class))).thenAnswer(inv -> {
            CarePlan cp = inv.getArgument(0);
            if (cp.getCarePlanId() == null) {
                cp.setCarePlanId(88);
            }
            return cp;
        });

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        CarePlanResponse created = carePlanService.createCarePlan(
                doctor, 1,
                new CreateCarePlanRequest("Stabilize blood pressure", "Low sodium diet", LocalDate.of(2026, 12, 8), null));

        assertThat(created.carePlanId()).isEqualTo(88);
        assertThat(created.status()).isEqualTo("Active");
        assertThat(created.doctorName()).isEqualTo("Dr. Minh");
        verify(auditLogService).record(
                eq(300), eq("CREATE_CARE_PLAN"), eq("CarePlan"), eq(88L), org.mockito.ArgumentMatchers.<Integer>any(), anyString(), eq("127.0.0.1"));

        CarePlan existing = CarePlan.builder()
                .carePlanId(88)
                .patient(patient)
                .doctorId(10)
                .treatmentGoals("Stabilize blood pressure")
                .startDate(LocalDate.of(2026, 12, 8))
                .status("Active")
                .build();
        when(carePlanRepository.findById(88)).thenReturn(Optional.of(existing));

        CarePlanResponse closed = carePlanService.updateCarePlan(
                doctor, 88,
                new UpdateCarePlanRequest("Goal achieved", "Maintain walking", LocalDate.of(2026, 12, 8), LocalDate.of(2026, 12, 30), "Closed"));

        assertThat(closed.status()).isEqualTo("Closed");
        verify(auditLogService).record(
                eq(300), eq("UPDATE_CARE_PLAN"), eq("CarePlan"), eq(88L), org.mockito.ArgumentMatchers.<Integer>any(), anyString(), eq("127.0.0.1"));
    }

    @Test
    void nonResponsibleDoctorCannotCreateCarePlan() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));

        CurrentActor otherDoctor = new CurrentActor(301, "Doctor", "127.0.0.1");
        CreateCarePlanRequest req = new CreateCarePlanRequest("Goal", null, LocalDate.of(2026, 12, 8), null);

        assertThatThrownBy(() -> carePlanService.createCarePlan(otherDoctor, 1, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void createCarePlanRejectsEndDateBeforeStartDate() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        CreateCarePlanRequest req = new CreateCarePlanRequest(
                "Goal", null, LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 5));

        assertThatThrownBy(() -> carePlanService.createCarePlan(doctor, 1, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    private Patient samplePatient(int id, int doctorId) {
        return Patient.builder()
                .patientId(id)
                .userId(101)
                .responsibleDoctorId(doctorId)
                .patientCode("PT-001")
                .dateOfBirth(LocalDate.of(1950, 5, 10))
                .gender("Male")
                .status("Active")
                .build();
    }
}
