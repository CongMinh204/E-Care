package com.ecare.backend.service;

import com.ecare.backend.dto.prescription.CreatePrescriptionRequest;
import com.ecare.backend.dto.prescription.PrescriptionItemRequest;
import com.ecare.backend.dto.prescription.UpdatePrescriptionRequest;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Medicine;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.Prescription;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PrescriptionIdentityServiceTest {
    private static final CurrentActor DOCTOR = new CurrentActor(300, "Doctor", "127.0.0.1");
    private static final LocalDate START = LocalDate.of(2026, 12, 10);

    @Mock private PrescriptionRepository prescriptions;
    @Mock private PrescriptionItemRepository items;
    @Mock private MedicationDoseRepository doses;
    @Mock private AppointmentRepository appointments;
    @Mock private DoctorRepository doctors;
    @Mock private MedicineRepository medicines;
    @Mock private PatientRepository patients;
    @Mock private FamilyLinkRepository families;
    @Mock private AuditLogService audit;

    private PrescriptionService service;
    private Patient patient;

    @BeforeEach
    void setUp() {
        lenient().when(prescriptions.findByIdForUpdate(any())).thenAnswer(inv -> prescriptions.findById(inv.getArgument(0)));
        service = new PrescriptionService(prescriptions, items, doses, appointments, doctors, medicines,
                new PatientAccessService(patients, doctors, families, appointments), audit);
        patient = Patient.builder().patientId(1).userId(101).responsibleDoctorId(10).build();
        Appointment appointment = new Appointment();
        appointment.setAppointmentId(100);
        appointment.setPatient(patient);
        appointment.setStatus("Completed");
        lenient().when(patients.findById(1)).thenReturn(Optional.of(patient));
        lenient().when(doctors.findDoctorIdByUserId(300)).thenReturn(Optional.of(10));
        lenient().when(appointments.findById(100)).thenReturn(Optional.of(appointment));
        lenient().when(medicines.findById(4)).thenReturn(Optional.of(medicine(4, "2.5mg", true)));
        lenient().when(medicines.findById(5)).thenReturn(Optional.of(medicine(5, "5mg", true)));
        lenient().when(medicines.findByIsActiveTrueOrderByInnNameAsc())
                .thenReturn(List.of(medicine(4, "2.5mg", true), medicine(5, "5mg", true)));
        lenient().when(prescriptions.save(any())).thenAnswer(inv -> {
            Prescription rx = inv.getArgument(0);
            if (rx.getPrescriptionId() == null) rx.setPrescriptionId(200);
            return rx;
        });
        lenient().when(items.save(any())).thenAnswer(inv -> {
            PrescriptionItem item = inv.getArgument(0);
            if (item.getItemId() == null) item.setItemId(201);
            return item;
        });
    }

    @Test
    void sameMedicineIdCannotBypassDuplicateCheckByChangingNameOrTimes() {
        var first = item(4, 7);
        var second = item(4, 7);
        second.setMedicineName("Bisoprolol 2.5mg");
        second.setScheduleTimes("19:30");

        assertCode(() -> service.createPrescription(DOCTOR, create(START, null, first, second)), "DUPLICATE_MEDICINE");
        verify(prescriptions, never()).save(any());
    }

    @Test
    void differentStrengthIdsAreAllowedWithoutIngredientWarningAndUseCatalogNames() {
        var first = item(4, 7);
        var second = item(5, 7);
        first.setMedicineName("Identical untrusted name");
        second.setMedicineName("Identical untrusted name");

        var response = service.createPrescription(DOCTOR, create(START, null, first, second));

        assertThat(response.getItems()).extracting(i -> i.getMedicineId()).containsExactly(4, 5);
        assertThat(response.getItems()).extracting(i -> i.getMedicineName())
                .containsExactly("Bisoprolol (Concor) 2.5mg", "Bisoprolol (Concor) 5mg");
        assertThat(response.getItems()).allMatch(i -> i.isCurrent());
    }

    @ParameterizedTest
    @CsvSource({
            "2026-12-09,1,false",
            "2026-12-09,2,true",
            "2026-12-10,1,true",
            "2026-12-16,1,true",
            "2026-12-17,1,false",
            "2026-12-01,30,true"
    })
    void checksInclusivePerMedicineDateOverlap(String date, int duration, boolean overlaps) {
        existing(4, true, "Active");
        var request = create(LocalDate.parse(date), null, item(4, duration));

        if (overlaps) {
            assertCode(() -> service.createPrescription(DOCTOR, request), "MEDICINE_ALREADY_PRESCRIBED");
        } else {
            assertThat(service.createPrescription(DOCTOR, request).getItems()).hasSize(1);
        }
    }

    @Test
    void longerPrescriptionHeaderDoesNotExtendAnItemsDuration() {
        Prescription rx = existing(4, true, "Active");
        rx.setEndDate(START.plusDays(60));

        assertThat(service.createPrescription(DOCTOR, create(START.plusDays(7), null, item(4, 1)))
                .getItems()).hasSize(1);
    }

    @Test
    void retiredItemDoesNotBlockAnotherActivePrescription() {
        existing(4, false, "Active");

        assertThat(service.createPrescription(DOCTOR, create(START, null, item(4, 7))).getItems()).hasSize(1);
    }

    @Test
    void stoppedPrescriptionDoesNotBlockTheSameMedicine() {
        existing(4, true, "Cancelled");

        assertThat(service.createPrescription(DOCTOR, create(START, null, item(4, 7))).getItems()).hasSize(1);
    }

    @Test
    void overlappingUnresolvedLegacyItemRequiresCatalogSelectionInsteadOfGuessing() {
        existing(null, true, "Active");

        assertCode(() -> service.createPrescription(DOCTOR, create(START, null, item(4, 7))),
                "PRESCRIPTION_MEDICINE_UNRESOLVED");
    }

    @Test
    void unresolvedLegacyItemOutsideTheNewWindowDoesNotBlock() {
        existing(null, true, "Active");

        assertThat(service.createPrescription(DOCTOR, create(START.plusDays(7), null, item(4, 1)))
                .getItems()).hasSize(1);
    }

    @Test
    void rejectsEndDateBeforeFinalDoseWithoutSavingAnything() {
        assertCode(() -> service.createPrescription(DOCTOR, create(START, START.plusDays(5), item(4, 7))),
                "PRESCRIPTION_END_DATE_TOO_EARLY");
        verify(prescriptions, never()).save(any());
    }

    @Test
    void acceptsOneDayCourseAndAnEndDateOnTheFinalDay() {
        var response = service.createPrescription(DOCTOR, create(START, START, item(4, 1)));

        assertThat(response.getItems()).hasSize(1);
        assertThat(response.getEndDate()).isEqualTo(START);
    }

    @Test
    void rejectsUnknownAndInactiveIdsInsteadOfTrustingMedicineName() {
        assertCode(() -> service.createPrescription(DOCTOR, create(START, null, item(999, 7))),
                "MEDICINE_NOT_AVAILABLE");
        when(medicines.findById(5)).thenReturn(Optional.of(medicine(5, "5mg", false)));
        assertCode(() -> service.createPrescription(DOCTOR, create(START, null, item(5, 7))),
                "MEDICINE_NOT_AVAILABLE");
    }

    @Test
    void updateRetiresPriorVersionsWithoutDeletingItemsOrPastDoses() {
        Prescription rx = existing(4, true, "Active");
        when(prescriptions.findById(55)).thenReturn(Optional.of(rx));
        PrescriptionItem old = items.findByPrescriptionPrescriptionId(55).getFirst();
        var request = UpdatePrescriptionRequest.builder().startDate(START)
                .items(List.of(item(5, 7))).build();

        var response = service.updatePrescription(DOCTOR, 55, request);

        assertThat(old.isCurrent()).isFalse();
        assertThat(old.getMedicineName()).isEqualTo("Legacy snapshot");
        assertThat(response.getItems()).hasSize(2);
        assertThat(response.getItems()).filteredOn(i -> i.isCurrent()).extracting(i -> i.getMedicineId())
                .containsExactly(5);
        verify(items, never()).delete(any());
        verify(doses).deleteFutureDoses(eq(55), eq("Pending"), any());
    }

    @Test
    void invalidUpdateDoesNotRetireCurrentItemsOrDeleteDoses() {
        Prescription rx = existing(4, true, "Active");
        when(prescriptions.findById(55)).thenReturn(Optional.of(rx));
        PrescriptionItem old = items.findByPrescriptionPrescriptionId(55).getFirst();
        var request = UpdatePrescriptionRequest.builder().startDate(START)
                .items(List.of(item(5, 7), item(5, 7))).build();

        assertCode(() -> service.updatePrescription(DOCTOR, 55, request), "DUPLICATE_MEDICINE");

        assertThat(old.isCurrent()).isTrue();
        verify(doses, never()).deleteFutureDoses(any(), anyString(), any());
    }

    private Medicine medicine(int id, String strength, boolean active) {
        return Medicine.builder().medicineId(id).innName("Bisoprolol").brandName("Concor")
                .strength(strength).defaultUnit("Viên").route("Uống").isActive(active).build();
    }

    private PrescriptionItemRequest item(Integer id, int days) {
        return PrescriptionItemRequest.builder().medicineId(id).medicineName("Bisoprolol (Concor) 2.5mg")
                .dosage("1").unit("Viên").frequencyPerDay(1).scheduleTimes("07:30")
                .durationDays(days).instructions("Dữ liệu thử nghiệm").build();
    }

    private CreatePrescriptionRequest create(LocalDate start, LocalDate end, PrescriptionItemRequest... rows) {
        return CreatePrescriptionRequest.builder().patientId(1).appointmentId(100)
                .startDate(start).endDate(end).items(List.of(rows)).build();
    }

    private Prescription existing(Integer medicineId, boolean current, String status) {
        Prescription rx = Prescription.builder().prescriptionId(55).patient(patient).doctorId(10)
                .startDate(START).status(status).build();
        PrescriptionItem row = PrescriptionItem.builder().itemId(77).prescription(rx)
                .medicineId(medicineId).current(current).medicineName("Legacy snapshot")
                .dosage("1").unit("Viên").frequencyPerDay(1).scheduleTimes("07:30").durationDays(7).build();
        lenient().when(prescriptions.findByPatientPatientIdOrderByStartDateDesc(1)).thenReturn(List.of(rx));
        lenient().when(items.findByPrescriptionPrescriptionId(55)).thenReturn(List.of(row));
        return rx;
    }

    private void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable call, String code) {
        assertThatThrownBy(call).isInstanceOf(ApiException.class).extracting("errorCode").asString().isEqualTo(code);
    }
}
