package com.ecare.backend.service;

import com.ecare.backend.dto.prescription.CreatePrescriptionRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.dto.prescription.PrescriptionResponse;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.Medicine;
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
import com.ecare.backend.repository.MedicineRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.PrescriptionItemRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PrescriptionServiceTest {

    @Mock
    private PrescriptionRepository prescriptionRepository;
    @Mock
    private PrescriptionItemRepository prescriptionItemRepository;
    @Mock
    private MedicationDoseRepository medicationDoseRepository;
    @Mock
    private AppointmentRepository appointmentRepository;
    @Mock
    private DoctorRepository doctorRepository;
    @Mock
    private MedicineRepository medicineRepository;
    @Mock
    private PatientRepository patientRepository;
    @Mock
    private FamilyLinkRepository familyLinkRepository;
    @Mock
    private AuditLogService auditLogService;

    private PrescriptionService prescriptionService;

    @BeforeEach
    void setUp() {
        lenient().when(prescriptionRepository.findByIdForUpdate(any()))
                .thenAnswer(inv -> prescriptionRepository.findById(inv.getArgument(0)));
        PatientAccessService accessService = new PatientAccessService(
                patientRepository, doctorRepository, familyLinkRepository, appointmentRepository);
        prescriptionService = new PrescriptionService(
                prescriptionRepository,
                prescriptionItemRepository,
                medicationDoseRepository,
                appointmentRepository,
                doctorRepository,
                medicineRepository,
                accessService,
                auditLogService
        );
        List<Medicine> catalog = List.of(
                Medicine.builder().medicineId(1).innName("Amlodipine").brandName("Amlor")
                        .strength("5mg").defaultUnit("Viên").route("Uống").isActive(true).build(),
                Medicine.builder().medicineId(2).innName("Losartan").brandName("Cozaar")
                        .strength("50mg").defaultUnit("Viên").route("Uống").isActive(true).build(),
                Medicine.builder().medicineId(3).innName("Metformin").brandName("Glucophage")
                        .strength("500mg").defaultUnit("Viên").route("Uống").isActive(true).build()
        );
        for (Medicine medicine : catalog) {
            lenient().when(medicineRepository.findById(medicine.getMedicineId())).thenReturn(Optional.of(medicine));
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void responsibleDoctorCreatesPrescriptionAndGeneratesMedicationDoses() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Booked", LocalDateTime.of(2026, 12, 8, 9, 0));

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(doctorRepository.findDoctorFullName(10)).thenReturn(Optional.of("Dr. Minh"));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));
        when(prescriptionRepository.save(any(Prescription.class))).thenAnswer(inv -> {
            Prescription p = inv.getArgument(0);
            p.setPrescriptionId(55);
            return p;
        });
        when(prescriptionItemRepository.save(any(PrescriptionItem.class))).thenAnswer(inv -> {
            PrescriptionItem item = inv.getArgument(0);
            item.setItemId(77);
            return item;
        });

        PrescriptionItemRequest itemReq = PrescriptionItemRequest.builder()
                .medicineId(1)
                .medicineName("Amlodipine")
                .dosage("5")
                .unit("mg")
                .frequencyPerDay(2)
                .scheduleTimes("20:00, 08:00")
                .durationDays(3)
                .instructions("After meal")
                .build();

        CreatePrescriptionRequest req = CreatePrescriptionRequest.builder()
                .patientId(1)
                .appointmentId(100)
                .diagnosis("Hypertension")
                .startDate(LocalDate.of(2026, 12, 9))
                .endDate(LocalDate.of(2026, 12, 11))
                .items(List.of(itemReq))
                .build();

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        PrescriptionResponse res = prescriptionService.createPrescription(doctor, req);

        assertThat(res.getPrescriptionId()).isEqualTo(55);
        assertThat(res.getStatus()).isEqualTo("Active");
        assertThat(res.getItems()).hasSize(1);
        assertThat(res.getItems().getFirst().getScheduleTimes()).isEqualTo("08:00,20:00");

        ArgumentCaptor<List<MedicationDose>> dosesCaptor = ArgumentCaptor.forClass(List.class);
        verify(medicationDoseRepository).saveAll(dosesCaptor.capture());
        List<MedicationDose> generated = dosesCaptor.getValue();
        assertThat(generated).hasSize(6); // 3 days * 2 doses/day
        assertThat(generated).allSatisfy(d -> assertThat(d.getStatus()).isEqualTo("Pending"));
        assertThat(generated.getFirst().getScheduledAt()).isEqualTo(LocalDateTime.of(2026, 12, 9, 8, 0));

        verify(auditLogService).recordInTransaction(
                eq(300), eq("CREATE_PRESCRIPTION"), eq("Prescription"), eq(55L), anyString(), eq("127.0.0.1"));
    }

    @Test
    void theDoctorOfTheAppointmentCanPrescribeWithoutBeingResponsible() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Booked", LocalDateTime.of(2026, 12, 8, 9, 0));
        Doctor examining = new Doctor();
        examining.setDoctorId(99);
        appointment.setDoctor(examining);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));
        when(prescriptionRepository.save(any(Prescription.class))).thenAnswer(inv -> inv.getArgument(0));
        when(prescriptionItemRepository.save(any(PrescriptionItem.class))).thenAnswer(inv -> inv.getArgument(0));

        PrescriptionResponse result = prescriptionService.createPrescription(
                new CurrentActor(301, "Doctor", "127.0.0.1"), oneMedicine(30));

        assertThat(result.getDoctorId()).isEqualTo(99);
    }

    @Test
    void aMedicineCannotBePrescribedForMoreThan90Days() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Booked", LocalDateTime.of(2026, 12, 8, 9, 0));
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));

        assertThatThrownBy(() -> prescriptionService.createPrescription(
                new CurrentActor(300, "Doctor", "127.0.0.1"), oneMedicine(91)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.PRESCRIPTION_TOO_LONG);
    }

    @Test
    void theResponsibleDoctorsVisitPrescriptionReplacesAnActivePrescriptionWithTheSameMedicine() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Booked", LocalDateTime.of(2026, 12, 8, 9, 0));
        appointment.setScheduledStart(LocalDateTime.of(2026, 12, 8, 9, 0));
        Doctor examining = new Doctor();
        examining.setDoctorId(10);
        appointment.setDoctor(examining);
        Prescription old = Prescription.builder().prescriptionId(7).patient(patient).doctorId(10)
                .startDate(LocalDate.of(2026, 12, 1)).status("Active").build();
        PrescriptionItem oldItem = PrescriptionItem.builder().prescription(old).medicineId(1).current(true)
                .durationDays(30).build();
        when(prescriptionRepository.findIdsForPatient(1)).thenReturn(List.of(7));
        when(prescriptionRepository.findByIdForUpdate(7)).thenReturn(Optional.of(old));
        when(prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(1)).thenReturn(List.of(old));
        when(prescriptionItemRepository.findByPrescriptionPrescriptionId(7)).thenReturn(List.of(oldItem));
        when(prescriptionRepository.save(any(Prescription.class))).thenAnswer(inv -> inv.getArgument(0));
        when(prescriptionItemRepository.save(any(PrescriptionItem.class))).thenAnswer(inv -> inv.getArgument(0));

        prescriptionService.createForVisit(301, "127.0.0.1", appointment, "THA",
                oneMedicine(30).getItems());

        assertThat(old.getStatus()).isEqualTo("Cancelled");
        var order = org.mockito.Mockito.inOrder(prescriptionRepository, prescriptionItemRepository,
                medicationDoseRepository);
        order.verify(prescriptionRepository).findByIdForUpdate(7);
        order.verify(prescriptionItemRepository).findByPrescriptionPrescriptionId(7);
        order.verify(medicationDoseRepository).deleteFutureDoses(eq(7), eq("Pending"), any(LocalDateTime.class));
    }

    @Test
    void replacementRechecksStoppedStateAfterAcquiringThePrescriptionLock() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Booked", LocalDateTime.of(2026, 12, 8, 9, 0));
        appointment.setScheduledStart(LocalDateTime.of(2026, 12, 8, 9, 0));
        Doctor examining = new Doctor();
        examining.setDoctorId(10);
        appointment.setDoctor(examining);
        Prescription stopped = Prescription.builder().prescriptionId(7).patient(patient).doctorId(10)
                .startDate(LocalDate.of(2026, 12, 1)).status("Cancelled").build();
        when(prescriptionRepository.findIdsForPatient(1)).thenReturn(List.of(7));
        when(prescriptionRepository.findByIdForUpdate(7)).thenReturn(Optional.of(stopped));
        when(prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(1)).thenReturn(List.of(stopped));
        when(prescriptionRepository.save(any(Prescription.class))).thenAnswer(inv -> inv.getArgument(0));
        when(prescriptionItemRepository.save(any(PrescriptionItem.class))).thenAnswer(inv -> inv.getArgument(0));

        prescriptionService.createForVisit(301, "127.0.0.1", appointment, "THA", oneMedicine(30).getItems());

        verify(prescriptionItemRepository, never()).findByPrescriptionPrescriptionId(7);
        verify(medicationDoseRepository, never()).deleteFutureDoses(eq(7), any(), any());
        verify(prescriptionRepository, never()).save(stopped);
    }

    @Test
    void anotherDoctorCannotReplaceTheResponsibleDoctorsPrescription() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Booked", LocalDateTime.of(2026, 12, 8, 9, 0));
        appointment.setScheduledStart(LocalDateTime.of(2026, 12, 8, 9, 0));
        Doctor examining = new Doctor();
        examining.setDoctorId(99);
        appointment.setDoctor(examining);
        Prescription old = Prescription.builder().prescriptionId(7).patient(patient).doctorId(10)
                .startDate(LocalDate.of(2026, 12, 1)).status("Active").build();
        PrescriptionItem oldItem = PrescriptionItem.builder().prescription(old).medicineId(1).current(true)
                .durationDays(30).build();
        when(prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(1)).thenReturn(List.of(old));
        when(prescriptionItemRepository.findByPrescriptionPrescriptionId(7)).thenReturn(List.of(oldItem));

        assertThatThrownBy(() -> prescriptionService.createForVisit(301, "127.0.0.1", appointment, "THA",
                oneMedicine(30).getItems()))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.MEDICINE_ALREADY_PRESCRIBED);
        assertThat(old.getStatus()).isEqualTo("Active");
    }

    @Test
    void onlyTheResponsibleDoctorStopsAPrescription() {
        Patient patient = samplePatient(1, 10);
        Prescription rx = Prescription.builder().prescriptionId(7).patient(patient).doctorId(99)
                .startDate(LocalDate.of(2026, 12, 1)).status("Active").build();
        when(prescriptionRepository.findById(7)).thenReturn(Optional.of(rx));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));

        assertThatThrownBy(() -> prescriptionService.stopPrescription(new CurrentActor(301, "Doctor", "127.0.0.1"), 7))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    private static CreatePrescriptionRequest oneMedicine(int days) {
        return CreatePrescriptionRequest.builder()
                .patientId(1)
                .appointmentId(100)
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineId(1).medicineName("Amlodipine").dosage("5").unit("mg")
                        .frequencyPerDay(1).scheduleTimes("08:00").durationDays(days)
                        .instructions("Sau ăn").build()))
                .build();
    }

    @Test
    void nonResponsibleDoctorCannotCreatePrescription() {
        Patient patient = samplePatient(1, 10);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(301)).thenReturn(Optional.of(99));

        CreatePrescriptionRequest req = CreatePrescriptionRequest.builder()
                .patientId(1)
                .appointmentId(100)
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineId(1).medicineName("Amlodipine").dosage("5").unit("mg")
                        .frequencyPerDay(1).scheduleTimes("08:00").durationDays(3).build()))
                .build();

        CurrentActor otherDoctor = new CurrentActor(301, "Doctor", "127.0.0.1");

        assertThatThrownBy(() -> prescriptionService.createPrescription(otherDoctor, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void createPrescriptionRejectsUncheckedInBookedAppointment() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Booked", null);

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));

        CreatePrescriptionRequest req = CreatePrescriptionRequest.builder()
                .patientId(1)
                .appointmentId(100)
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineId(1).medicineName("Amlodipine").dosage("5").unit("mg")
                        .frequencyPerDay(1).scheduleTimes("08:00").durationDays(3).build()))
                .build();

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");

        assertThatThrownBy(() -> prescriptionService.createPrescription(doctor, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .asString()
                .isEqualTo("APPOINTMENT_NOT_READY_FOR_PRESCRIPTION");
    }

    @Test
    void createPrescriptionRejectsMismatchedFrequencyAndScheduleTimes() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Completed", LocalDateTime.of(2026, 12, 8, 9, 0));

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));

        CreatePrescriptionRequest req = CreatePrescriptionRequest.builder()
                .patientId(1)
                .appointmentId(100)
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineId(1).medicineName("Amlodipine").dosage("5").unit("mg")
                        .frequencyPerDay(2).scheduleTimes("08:00").durationDays(3).build()))
                .build();

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");

        assertThatThrownBy(() -> prescriptionService.createPrescription(doctor, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @Test
    void updatePrescriptionPreservesAndRetiresPreviousItemVersions() {
        Patient patient = samplePatient(1, 10);
        Prescription existing = Prescription.builder()
                .prescriptionId(55)
                .patient(patient)
                .doctorId(10)
                .appointmentId(100)
                .diagnosis("Original diagnosis")
                .startDate(LocalDate.now().plusDays(2))
                .status("Active")
                .build();
        PrescriptionItem itemWithHistory = PrescriptionItem.builder().itemId(71).prescription(existing).build();
        PrescriptionItem itemWithoutHistory = PrescriptionItem.builder().itemId(72).prescription(existing).build();

        when(prescriptionRepository.findById(55)).thenReturn(Optional.of(existing));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(doctorRepository.findDoctorFullName(10)).thenReturn(Optional.of("Dr. Minh"));
        when(prescriptionItemRepository.findByPrescriptionPrescriptionId(55))
                .thenReturn(List.of(itemWithHistory, itemWithoutHistory));
        when(prescriptionRepository.save(any(Prescription.class))).thenAnswer(inv -> inv.getArgument(0));
        when(prescriptionItemRepository.save(any(PrescriptionItem.class))).thenAnswer(inv -> {
            PrescriptionItem item = inv.getArgument(0);
            item.setItemId(73);
            return item;
        });

        UpdatePrescriptionRequest req = UpdatePrescriptionRequest.builder()
                .diagnosis("Original diagnosis")
                .startDate(LocalDate.now().plusDays(3))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineId(2).medicineName("Losartan").dosage("50").unit("mg")
                        .frequencyPerDay(1).scheduleTimes("09:00").durationDays(2).build()))
                .build();

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        PrescriptionResponse res = prescriptionService.updatePrescription(doctor, 55, req);

        assertThat(res.getDiagnosis()).isEqualTo("Original diagnosis");
        verify(medicationDoseRepository)
                .deleteFutureDoses(
                        eq(55), eq("Pending"), any(LocalDateTime.class));
        verify(prescriptionItemRepository, never()).delete(itemWithHistory);
        verify(prescriptionItemRepository, never()).delete(itemWithoutHistory);
        assertThat(itemWithHistory.isCurrent()).isFalse();
        assertThat(itemWithoutHistory.isCurrent()).isFalse();
        verify(auditLogService).recordInTransaction(
                eq(300), eq("UPDATE_PRESCRIPTION"), eq("Prescription"), eq(55L), anyString(), eq("127.0.0.1"));
    }

    @Test
    void createPrescriptionRejectsDuplicateMedicineWithinSameRequest() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Completed", null);

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));

        PrescriptionItemRequest first = PrescriptionItemRequest.builder()
                .medicineId(1)
                .medicineName("Amlodipine 5mg").dosage("1").unit("Viên")
                .frequencyPerDay(1).scheduleTimes("07:30").durationDays(30)
                .instructions("Uống sau ăn sáng").build();
        PrescriptionItemRequest second = PrescriptionItemRequest.builder()
                .medicineId(1)
                .medicineName("amlodipine 5mg").dosage("1").unit("Viên")
                .frequencyPerDay(1).scheduleTimes("19:30").durationDays(30)
                .instructions("Uống sau ăn tối").build();

        CreatePrescriptionRequest req = CreatePrescriptionRequest.builder()
                .patientId(1).appointmentId(100).startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(first, second)).build();

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        assertThatThrownBy(() -> prescriptionService.createPrescription(doctor, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .asString()
                .isEqualTo("DUPLICATE_MEDICINE");
    }

    @Test
    void createPrescriptionRejectsMedicineNotInCatalog() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Completed", null);

        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));

        CreatePrescriptionRequest req = CreatePrescriptionRequest.builder()
                .patientId(1).appointmentId(100).startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(PrescriptionItemRequest.builder()
                        .medicineId(999).medicineName("Thuốc tự bịa 999mg").dosage("1").unit("Viên")
                        .frequencyPerDay(1).scheduleTimes("07:30").durationDays(5)
                        .instructions("Uống sau ăn sáng").build()))
                .build();

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        assertThatThrownBy(() -> prescriptionService.createPrescription(doctor, req))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .asString()
                .isEqualTo("MEDICINE_NOT_AVAILABLE");
    }

    @Test
    void stopPrescriptionCancelsFuturePendingDosesAndMarksCancelled() {
        Patient patient = samplePatient(1, 10);
        Prescription existing = Prescription.builder()
                .prescriptionId(55)
                .patient(patient)
                .doctorId(10)
                .appointmentId(100)
                .startDate(LocalDate.of(2026, 12, 8))
                .status("Active")
                .build();

        when(prescriptionRepository.findById(55)).thenReturn(Optional.of(existing));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(doctorRepository.findDoctorFullName(10)).thenReturn(Optional.of("Dr. Minh"));
        when(prescriptionRepository.save(any(Prescription.class))).thenAnswer(inv -> inv.getArgument(0));
        when(prescriptionItemRepository.findByPrescriptionPrescriptionId(55)).thenReturn(List.of());

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");
        PrescriptionResponse res = prescriptionService.stopPrescription(doctor, 55);

        assertThat(res.getStatus()).isEqualTo("Cancelled");
        verify(medicationDoseRepository)
                .deleteFutureDoses(
                        eq(55), eq("Pending"), any(LocalDateTime.class));
        verify(auditLogService).recordInTransaction(
                eq(300), eq("STOP_PRESCRIPTION"), eq("Prescription"), eq(55L), anyString(), eq("127.0.0.1"));
    }

    @Test
    void stopPrescriptionRejectsAlreadyCancelledPrescription() {
        Patient patient = samplePatient(1, 10);
        Prescription cancelled = Prescription.builder()
                .prescriptionId(55)
                .patient(patient)
                .doctorId(10)
                .appointmentId(100)
                .startDate(LocalDate.of(2026, 12, 8))
                .status("Cancelled")
                .build();

        when(prescriptionRepository.findById(55)).thenReturn(Optional.of(cancelled));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));

        CurrentActor doctor = new CurrentActor(300, "Doctor", "127.0.0.1");

        assertThatThrownBy(() -> prescriptionService.stopPrescription(doctor, 55))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .asString()
                .isEqualTo("PRESCRIPTION_NOT_ACTIVE");
    }

    @Test
    void createPrescriptionRejectsCancelledAppointmentWithSpecificCode() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Cancelled", null);
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));
        CreatePrescriptionRequest request = CreatePrescriptionRequest.builder()
                .patientId(1).appointmentId(100).startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(validMedicineRequest("Amlodipine"))).build();

        assertThatThrownBy(() -> prescriptionService.createPrescription(
                new CurrentActor(300, "Doctor", "127.0.0.1"), request))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").asString().isEqualTo("APPOINTMENT_CANCELLED");

        verify(prescriptionRepository, never()).save(any(Prescription.class));
    }

    @Test
    void updatePrescriptionRejectsInactivePrescriptionWithoutChangingDoses() {
        Patient patient = samplePatient(1, 10);
        Prescription prescription = Prescription.builder()
                .prescriptionId(55).patient(patient).status("Cancelled").build();
        when(prescriptionRepository.findById(55)).thenReturn(Optional.of(prescription));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        UpdatePrescriptionRequest request = UpdatePrescriptionRequest.builder()
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(validMedicineRequest("Amlodipine"))).build();

        assertThatThrownBy(() -> prescriptionService.updatePrescription(
                new CurrentActor(300, "Doctor", "127.0.0.1"), 55, request))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").asString().isEqualTo("PRESCRIPTION_NOT_ACTIVE");

        verify(medicationDoseRepository, never()).deleteFutureDoses(any(), anyString(), any());
        verify(prescriptionRepository, never()).save(any(Prescription.class));
    }

    @Test
    void createPrescriptionRejectsMedicineInAnotherActivePrescription() {
        Patient patient = samplePatient(1, 10);
        Appointment appointment = sampleAppointment(100, patient, "Completed", null);
        Prescription existing = Prescription.builder()
                .prescriptionId(55).patient(patient).status("Active").startDate(LocalDate.of(2026, 12, 9)).build();
        PrescriptionItem existingItem = PrescriptionItem.builder()
                .itemId(77).prescription(existing).medicineName("Amlodipine").medicineId(1).durationDays(3).build();
        when(patientRepository.findById(1)).thenReturn(Optional.of(patient));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        when(appointmentRepository.findById(100)).thenReturn(Optional.of(appointment));
        when(prescriptionRepository.findByPatientPatientIdOrderByStartDateDesc(1)).thenReturn(List.of(existing));
        when(prescriptionItemRepository.findByPrescriptionPrescriptionId(55)).thenReturn(List.of(existingItem));
        CreatePrescriptionRequest request = CreatePrescriptionRequest.builder()
                .patientId(1).appointmentId(100).startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(validMedicineRequest("amlodipine"))).build();

        assertThatThrownBy(() -> prescriptionService.createPrescription(
                new CurrentActor(300, "Doctor", "127.0.0.1"), request))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").asString().isEqualTo("MEDICINE_ALREADY_PRESCRIBED");

        verify(prescriptionRepository, never()).save(any(Prescription.class));
    }

    @Test
    void appendingMedicineToLegacyDuplicateItemsReportsDuplicateWithoutChangingHistory() {
        Patient patient = samplePatient(1, 10);
        Prescription prescription = Prescription.builder()
                .prescriptionId(55).patient(patient).status("Active").startDate(LocalDate.of(2026, 12, 9)).build();
        when(prescriptionRepository.findById(55)).thenReturn(Optional.of(prescription));
        when(doctorRepository.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        UpdatePrescriptionRequest request = UpdatePrescriptionRequest.builder()
                .startDate(LocalDate.of(2026, 12, 9))
                .items(List.of(
                        validMedicineRequest("Giảm Huyết Áp"),
                        validMedicineRequest(" giảm huyết áp "),
                        validMedicineRequest("Aspirin (Aspirin pH8) 81mg")))
                .build();

        assertThatThrownBy(() -> prescriptionService.updatePrescription(
                new CurrentActor(300, "Doctor", "127.0.0.1"), 55, request))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").asString().isEqualTo("DUPLICATE_MEDICINE");

        verify(medicationDoseRepository, never()).deleteFutureDoses(any(), anyString(), any());
        verify(prescriptionItemRepository, never()).delete(any(PrescriptionItem.class));
        verify(prescriptionRepository, never()).save(any(Prescription.class));
    }

    private PrescriptionItemRequest validMedicineRequest(String name) {
        return PrescriptionItemRequest.builder()
                .medicineId(1).medicineName(name).dosage("1").unit("Viên")
                .frequencyPerDay(1).scheduleTimes("07:30").durationDays(3)
                .instructions("Uống theo chỉ định").build();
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

    private Appointment sampleAppointment(int id, Patient patient, String status, LocalDateTime checkInTime) {
        Appointment a = new Appointment();
        a.setAppointmentId(id);
        a.setPatient(patient);
        a.setStatus(status);
        a.setCheckInTime(checkInTime);
        return a;
    }
}
