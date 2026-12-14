package com.ecare.backend.service;

import com.ecare.backend.dto.medication.MedicationAdherenceResponse;
import com.ecare.backend.dto.medication.MedicationDoseResponse;
import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.Prescription;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.repository.NursingCareOrderRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.lenient;

@ExtendWith(MockitoExtension.class)
class MedicationDoseServiceTest {

    @Mock
    private MedicationDoseRepository medicationDoseRepository;
    @Mock
    private NursingCareOrderRepository nursingCareOrderRepository;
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
    @Mock
    private PrescriptionRepository prescriptionRepository;

    private MedicationDoseService medicationDoseService;

    @BeforeEach
    void setUp() {
        lenient().when(medicationDoseRepository.findPrescriptionIdByDoseId(1001L)).thenReturn(Optional.of(55));
        lenient().when(prescriptionRepository.findByIdForUpdate(55))
                .thenReturn(Optional.of(Prescription.builder().prescriptionId(55).build()));
        PatientAccessService accessService = new PatientAccessService(
                patientRepository, doctorRepository, familyLinkRepository, appointmentRepository);
        medicationDoseService = new MedicationDoseService(
                medicationDoseRepository, nursingCareOrderRepository, accessService, auditLogService, prescriptionRepository);
    }

    @Test
    void elderlyConfirmsOwnPendingDose() {
        Patient patient = samplePatient(1, 101, 10);
        MedicationDose dose = sampleDose(1001L, patient, "Pending");

        when(medicationDoseRepository.findById(1001L)).thenReturn(Optional.of(dose));
        when(medicationDoseRepository.save(any(MedicationDose.class))).thenAnswer(inv -> inv.getArgument(0));

        CurrentActor elderly = new CurrentActor(101, "Elderly", "127.0.0.1");
        MedicationDoseResponse res = medicationDoseService.confirmDose(elderly, 1001L);

        assertThat(res.getStatus()).isEqualTo("Taken");
        assertThat(res.getConfirmedBy()).isEqualTo(101);
        assertThat(res.getConfirmedAt()).isNotNull();
        verify(auditLogService).recordInTransaction(
                eq(101), eq("CONFIRM_MEDICATION_DOSE"), eq("MedicationDose"), eq(1001L), anyString(), eq("127.0.0.1"));
    }

    @Test
    void checkedInNurseConfirmsDoseForPatient() {
        Patient patient = samplePatient(1, 101, 10);
        MedicationDose dose = sampleDose(1001L, patient, "Pending");

        when(medicationDoseRepository.findById(1001L)).thenReturn(Optional.of(dose));
        when(nursingCareOrderRepository.hasActiveCheckedInOrder(401, 1)).thenReturn(true);
        when(medicationDoseRepository.save(any(MedicationDose.class))).thenAnswer(inv -> inv.getArgument(0));

        CurrentActor nurse = new CurrentActor(401, "Nurse", "127.0.0.1");
        MedicationDoseResponse res = medicationDoseService.confirmDose(nurse, 1001L);

        assertThat(res.getStatus()).isEqualTo("Taken");
        assertThat(res.getConfirmedBy()).isEqualTo(401);
    }

    @Test
    void nurseNotCheckedInCannotConfirmDose() {
        Patient patient = samplePatient(1, 101, 10);
        MedicationDose dose = sampleDose(1001L, patient, "Pending");

        when(medicationDoseRepository.findById(1001L)).thenReturn(Optional.of(dose));
        when(nursingCareOrderRepository.hasActiveCheckedInOrder(402, 1)).thenReturn(false);

        CurrentActor nurse = new CurrentActor(402, "Nurse", "127.0.0.1");

        assertThatThrownBy(() -> medicationDoseService.confirmDose(nurse, 1001L))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void familyMemberCannotConfirmDose() {
        Patient patient = samplePatient(1, 101, 10);
        MedicationDose dose = sampleDose(1001L, patient, "Pending");

        when(medicationDoseRepository.findById(1001L)).thenReturn(Optional.of(dose));

        CurrentActor family = new CurrentActor(201, "Family Member", "127.0.0.1");

        assertThatThrownBy(() -> medicationDoseService.confirmDose(family, 1001L))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @ParameterizedTest
    @ValueSource(strings = {"Taken", "Missed"})
    void confirmRejectsAlreadyTakenOrMissedDose(String status) {
        Patient patient = samplePatient(1, 101, 10);
        MedicationDose missed = sampleDose(1001L, patient, status);

        when(medicationDoseRepository.findById(1001L)).thenReturn(Optional.of(missed));

        CurrentActor elderly = new CurrentActor(101, "Elderly", "127.0.0.1");

        assertThatThrownBy(() -> medicationDoseService.confirmDose(elderly, 1001L))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .asString()
                .isEqualTo("MEDICATION_DOSE_NOT_PENDING");

        assertThat(missed.getStatus()).isEqualTo(status);
    }

    @Test
    void assignedNurseWithOpenCareOrderCanViewPatientDoses() {
        Patient patient = samplePatient(1, 101, 10);
        MedicationDose dose = sampleDose(1001L, patient, "Pending");
        LocalDateTime from = LocalDateTime.of(2026, 12, 9, 0, 0);
        LocalDateTime to = LocalDateTime.of(2026, 12, 9, 23, 59);

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(nursingCareOrderRepository.hasOpenAssignedOrder(401, 1)).thenReturn(true);
        when(medicationDoseRepository.findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(1, from, to))
                .thenReturn(List.of(dose));

        CurrentActor nurse = new CurrentActor(401, "Nurse", "127.0.0.1");
        List<MedicationDoseResponse> doses = medicationDoseService.listDoses(nurse, 1, from, to);

        assertThat(doses).hasSize(1);
        assertThat(doses.getFirst().getMedicineName()).isEqualTo("Amlodipine");
    }

    @Test
    void unassignedNurseAndStaffCannotViewPatientDoses() {
        Patient patient = samplePatient(1, 101, 10);
        LocalDateTime from = LocalDateTime.of(2026, 12, 9, 0, 0);
        LocalDateTime to = LocalDateTime.of(2026, 12, 9, 23, 59);

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(nursingCareOrderRepository.hasOpenAssignedOrder(499, 1)).thenReturn(false);

        CurrentActor unassignedNurse = new CurrentActor(499, "Nurse", "127.0.0.1");
        CurrentActor staff = new CurrentActor(500, "Staff", "127.0.0.1");

        assertThatThrownBy(() -> medicationDoseService.listDoses(unassignedNurse, 1, from, to))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);

        assertThatThrownBy(() -> medicationDoseService.listDoses(staff, 1, from, to))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void adherenceCalculatesTakenMissedPendingAndRate() {
        Patient patient = samplePatient(1, 101, 10);
        LocalDateTime from = LocalDateTime.of(2026, 12, 1, 0, 0);
        LocalDateTime to = LocalDateTime.of(2026, 12, 9, 23, 59);

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(familyLinkRepository.hasAcceptedFamilyLink(201, 1)).thenReturn(true);
        when(medicationDoseRepository.findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(1, from, to))
                .thenReturn(List.of(
                        sampleDose(1L, patient, "Taken"),
                        sampleDose(2L, patient, "Taken"),
                        sampleDose(3L, patient, "Taken"),
                        sampleDose(4L, patient, "Missed"),
                        sampleDose(5L, patient, "Pending"),
                        sampleDose(6L, patient, "Pending")
                ));

        CurrentActor family = new CurrentActor(201, "Family Member", "127.0.0.1");
        MedicationAdherenceResponse res = medicationDoseService.getAdherence(family, 1, from, to);

        assertThat(res.getTotalDoses()).isEqualTo(6);
        assertThat(res.getTakenDoses()).isEqualTo(3);
        assertThat(res.getMissedDoses()).isEqualTo(1);
        assertThat(res.getPendingDoses()).isEqualTo(2);
        assertThat(res.getAdherenceRate()).isEqualByComparingTo(new BigDecimal("75.00"));
    }

    @Test
    void listDosesRejectsToBeforeFrom() {
        Patient patient = samplePatient(1, 101, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));

        CurrentActor elderly = new CurrentActor(101, "Elderly", "127.0.0.1");
        LocalDateTime from = LocalDateTime.of(2026, 12, 10, 0, 0);
        LocalDateTime to = LocalDateTime.of(2026, 12, 9, 0, 0);

        assertThatThrownBy(() -> medicationDoseService.listDoses(elderly, 1, from, to))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    private Patient samplePatient(int id, int userId, int doctorId) {
        return Patient.builder()
                .patientId(id)
                .userId(userId)
                .responsibleDoctorId(doctorId)
                .patientCode("PT-001")
                .dateOfBirth(LocalDate.of(1950, 5, 10))
                .gender("Male")
                .status("Active")
                .build();
    }

    private MedicationDose sampleDose(Long id, Patient patient, String status) {
        Prescription prescription = Prescription.builder().prescriptionId(55).patient(patient).build();
        PrescriptionItem item = PrescriptionItem.builder()
                .itemId(77)
                .prescription(prescription)
                .medicineName("Amlodipine")
                .dosage("5")
                .unit("mg")
                .instructions("After meal")
                .build();
        return MedicationDose.builder()
                .doseId(id)
                .prescriptionItem(item)
                .patient(patient)
                .scheduledAt(LocalDateTime.of(2026, 12, 9, 8, 0))
                .status(status)
                .build();
    }
}
