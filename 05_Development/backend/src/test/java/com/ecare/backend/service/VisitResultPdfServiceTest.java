package com.ecare.backend.service;

import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.MedicalRecord;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.MedicalRecordRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import com.ecare.backend.security.AuthenticatedUser;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class VisitResultPdfServiceTest {

    @Mock AppointmentRepository appointments;
    @Mock DoctorRepository doctors;
    @Mock FamilyLinkRepository familyLinks;
    @Mock MedicalRecordRepository records;
    @Mock UserRepository users;
    @Mock VitalReadingRepository vitals;
    @Mock PrescriptionService prescriptions;
    @Mock AuditLogService audit;
    @InjectMocks VisitResultPdfService service;

    private Appointment visit;

    @BeforeEach
    void setUp() {
        User doctorUser = new User();
        doctorUser.setUserId(300);
        doctorUser.setFullName("Trần Minh Quân");
        Doctor doctor = new Doctor();
        doctor.setDoctorId(1);
        doctor.setUser(doctorUser);
        doctor.setSpecialty("Nội tổng quát");
        doctor.setRoom("P.101");

        Patient patient = new Patient();
        patient.setPatientId(7);
        patient.setUserId(600);
        patient.setResponsibleDoctorId(1);
        patient.setPatientCode("BN0007");
        patient.setGender("Female");
        patient.setDateOfBirth(LocalDate.of(1950, 3, 1));
        patient.setAddress("Hà Nội");

        visit = new Appointment();
        visit.setAppointmentId(42);
        visit.setPatient(patient);
        visit.setDoctor(doctor);
        visit.setStatus("Completed");
        visit.setScheduledStart(LocalDateTime.of(2026, 12, 10, 8, 0));
        visit.setScheduledEnd(LocalDateTime.of(2026, 12, 10, 8, 30));
        visit.setReason("Đau đầu, chóng mặt");
        visit.setDiagnosis("Tăng huyết áp độ 1");
        visit.setConclusion("Điều trị thuốc, theo dõi huyết áp");
        visit.setAdvice("Ăn nhạt <ít muối>");

        User patientUser = new User();
        patientUser.setUserId(600);
        patientUser.setFullName("Nguyễn Thị Lan");
        when(appointments.findWithPeople(42)).thenReturn(Optional.of(visit));
        when(users.findById(600)).thenReturn(Optional.of(patientUser));
        MedicalRecord record = new MedicalRecord();
        record.setAllergies("Penicillin");
        when(records.findByPatientPatientId(7)).thenReturn(Optional.of(record));
        VitalReading reading = new VitalReading();
        reading.setSystolicBp(140);
        reading.setDiastolicBp(90);
        reading.setHeartRate(80);
        reading.setTemperature(new BigDecimal("36.80"));
        when(vitals.findFirstByAppointmentIdOrderByIdDesc(42)).thenReturn(Optional.of(reading));
        when(prescriptions.itemsOfAppointments(List.of(42))).thenReturn(Map.of(42, List.of(amlodipine())));
    }

    @Test
    void theElderlyUserGetsAPdfOfTheirVisitWithVietnameseText() throws Exception {
        byte[] pdf = service.export(new AuthenticatedUser(600, "Lan", UserRole.ELDERLY), 42, "127.0.0.1");

        assertThat(new String(pdf, 0, 5)).isEqualTo("%PDF-");
        try (PDDocument document = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("KẾT QUẢ KHÁM BỆNH", "NGUYỄN THỊ LAN", "Tăng huyết áp độ 1",
                    "Penicillin", "140/90", "Amlodipine", "60 Viên", "Ăn nhạt <ít muối>", "Trần Minh Quân");
        }
        verify(audit).record(600, VisitResultPdfService.EXPORT_VISIT_RESULT, "Appointment", 42L, null, "127.0.0.1");
    }

    @Test
    void aFamilyMemberWithAnAcceptedLinkCanExport() {
        when(familyLinks.hasAcceptedFamilyLink(700, 7)).thenReturn(true);

        assertThat(service.export(new AuthenticatedUser(700, "Con", UserRole.FAMILY_MEMBER), 42, null)).isNotEmpty();
    }

    @Test
    void anotherElderlyUserCannotExport() {
        assertThatThrownBy(() -> service.export(new AuthenticatedUser(601, "Khác", UserRole.ELDERLY), 42, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_FOUND);
        verify(audit, never()).record(any(), anyString(), anyString(), anyLong(), any(), any());
    }

    @Test
    void aDoctorWhoNeverTreatedThePatientCannotExport() {
        when(doctors.findDoctorIdByUserId(301)).thenReturn(Optional.of(9));
        when(appointments.doctorHasVisitWith(9, 7)).thenReturn(false);

        assertThatThrownBy(() -> service.export(new AuthenticatedUser(301, "BS khác", UserRole.DOCTOR), 42, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_FOUND);
    }

    @Test
    void aDoctorWhoExaminedThePatientCanExport() {
        when(doctors.findDoctorIdByUserId(302)).thenReturn(Optional.of(3));
        when(appointments.doctorHasVisitWith(eq(3), eq(7))).thenReturn(true);

        assertThat(service.export(new AuthenticatedUser(302, "BS Hà", UserRole.DOCTOR), 42, null)).isNotEmpty();
    }

    @Test
    void aVisitWithoutResultCannotBeExported() {
        visit.setStatus("Booked");

        assertThatThrownBy(() -> service.export(new AuthenticatedUser(600, "Lan", UserRole.ELDERLY), 42, null))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.APPOINTMENT_NOT_OPEN);
    }

    @Test
    void theQuantityIsDoseTimesFrequencyTimesDays() {
        PrescriptionItemResponse half = amlodipine();
        half.setDosage("0,5");
        PrescriptionItemResponse text = amlodipine();
        text.setDosage("1 gói");

        assertThat(VisitResultPdfService.quantity(amlodipine())).isEqualTo("60 Viên");
        assertThat(VisitResultPdfService.quantity(half)).isEqualTo("30 Viên");
        assertThat(VisitResultPdfService.quantity(text)).isEqualTo("60 lần dùng");
    }

    private static PrescriptionItemResponse amlodipine() {
        return PrescriptionItemResponse.builder().medicineName("Amlodipine 5mg").dosage("1").unit("Viên")
                .frequencyPerDay(2).scheduleTimes("08:00, 20:00").durationDays(30).instructions("Sau ăn").build();
    }
}
