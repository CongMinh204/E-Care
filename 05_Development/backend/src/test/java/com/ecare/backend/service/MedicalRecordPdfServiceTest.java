package com.ecare.backend.service;

import com.ecare.backend.dto.medicalrecord.*;
import com.ecare.backend.entity.*;
import com.ecare.backend.exception.*;
import com.ecare.backend.repository.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.io.IOException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MedicalRecordPdfServiceTest {
    @Mock PatientAccessService access;
    @Mock MedicalRecordService records;
    @Mock UserRepository users;
    @Mock PrescriptionRepository prescriptions;
    @Mock PrescriptionItemRepository items;
    @Mock AuditLogService audit;
    private MedicalRecordPdfService service;
    private final CurrentActor actor = new CurrentActor(300, "Doctor", "127.0.0.1");
    private Patient patient;
    private MedicalRecordResponse record;
    private LatestCompletedVisitResponse visit;

    @BeforeEach
    void setUp() {
        service = new MedicalRecordPdfService(access, records, users, prescriptions, items, audit,
                Clock.fixed(Instant.parse("2026-12-14T02:30:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
        patient = Patient.builder().patientId(7).userId(600).dateOfBirth(LocalDate.of(1952, 3, 12))
                .gender("Male").address("Thành phố Hồ Chí Minh")
                .emergencyContact("Nguyễn Thị Hà. Điện thoại: 0900000102")
                .healthBackground("Tăng huyết áp 5 năm").build();
        User user = new User(); user.setFullName("Nguyễn Văn An"); user.setPhone("0900000101"); user.setCccd("012345678901");
        lenient().when(access.findPatientOrThrow(7)).thenReturn(patient);
        lenient().when(users.findById(600)).thenReturn(Optional.of(user));
        visit = new LatestCompletedVisitResponse(42, 2, "Trần Minh Quân", "Nội tổng quát",
                LocalDateTime.of(2026, 12, 14, 9, 30), LocalDateTime.of(2026, 12, 14, 9, 15),
                "Tái khám", "Đau đầu ba ngày", "Tim đều", "Tăng huyết áp", "Điều trị ngoại trú",
                "Ăn nhạt <ít muối> & nghỉ ngơi", LocalDate.of(2026, 12, 28));
        record = record(visit, List.of());
        lenient().when(records.getMedicalRecord(actor, 7)).thenAnswer(inv -> record);
    }

    @Test
    void embedsTheApprovedMockupFontRegardlessOfServerFonts() throws Exception {
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            for (var page : document.getPages()) {
                for (var name : page.getResources().getFontNames()) {
                    var font = page.getResources().getFont(name);
                    assertThat(font.isEmbedded()).isTrue();
                    assertThat(font.getName()).contains("LiberationSerif");
                }
            }
        }
    }

    @Test
    void matchesTheMockupBodySizeAndAdministrativeLabelWeights() throws Exception {
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            var glyphs = new ArrayList<TextPosition>();
            new PDFTextStripper() {
                @Override
                protected void writeString(String text, List<TextPosition> positions) throws IOException {
                    glyphs.addAll(positions);
                    super.writeString(text, positions);
                }
            }.getText(document);
            String text = glyphs.stream().map(TextPosition::getUnicode).reduce("", String::concat);
            int label = text.indexOf("Họ và tên:");
            int value = text.indexOf("NGUYỄN VĂN AN");
            assertThat(label).isGreaterThanOrEqualTo(0);
            assertThat(value).isGreaterThan(label);
            assertThat(glyphs.subList(label, label + "Họ và tên:".length())).allSatisfy(glyph -> {
                assertThat(glyph.getFont().getName()).doesNotContain("Bold");
                assertThat(glyph.getFontSize()).isCloseTo(10.8f, within(0.01f));
            });
            assertThat(glyphs.subList(value, value + "NGUYỄN VĂN AN".length()))
                    .allSatisfy(glyph -> assertThat(glyph.getFont().getName()).contains("Bold"));
        }
    }

    @Test
    void exportsSavedVietnameseRecordAndChosenVisit() throws Exception {
        when(records.getLatestVitals(actor, 7)).thenReturn(new LatestVitalsResponse(7, 78, new BigDecimal("97"), LocalDateTime.of(2026, 12, 14, 9, 25)));
        Prescription rx = Prescription.builder().prescriptionId(15).patient(patient).appointmentId(42).startDate(LocalDate.of(2026, 12, 14)).build();
        PrescriptionItem current = medicine(rx, 1, "Amlodipine 5 mg", true);
        PrescriptionItem retired = medicine(rx, 2, "Retired medicine", false);
        when(prescriptions.findByAppointmentIdIn(List.of(42))).thenReturn(List.of(rx));
        when(items.findByPrescriptionPrescriptionIdIn(List.of(15))).thenReturn(List.of(current, retired));
        byte[] pdf = service.export(actor, 7);
        try (var document = Loader.loadPDF(pdf)) {
            assertThat(new String(pdf, 0, 5)).isEqualTo("%PDF-");
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("NGUYỄN VĂN AN", "Nội tổng quát", "Đau đầu ba ngày", "Tim đều",
                    "Amlodipine 5 mg", "20/12/2026", "Ăn nhạt <ít muối> & nghỉ ngơi", "09:25", "78", "Trần Minh Quân");
            assertThat(text).doesNotContain("Retired medicine", "Bác sĩ phụ trách:", "Bác sĩ khám:", "(In hoa)");
            assertThat(text.indexOf("Điện thoại:")).isGreaterThan(text.indexOf("Nguyễn Thị Hà"));
        }
        Files.createDirectories(Path.of("target/medical-record-pdf"));
        Files.write(Path.of("target/medical-record-pdf/ordinary.pdf"), pdf);
        verify(audit).record(300, "EXPORT_MEDICAL_RECORD", "MedicalRecord", 50L, null, "127.0.0.1");
    }

    @Test
    void omitsUnknownVisitFieldsAndDoesNotInventAContactPhone() throws Exception {
        record = record(null, List.of());
        patient.setEmergencyContact("Contact information not supplied");
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("Contact information not supplied", "Tự đến", "Penicillin");
            assertThat(text).doesNotContain("Chuyên khoa:", "Quá trình bệnh lý", "Khám lâm sàng", "Phương pháp điều trị", "Điện thoại:", "BÁC SĨ KHÁM BỆNH");
        }
        verifyNoInteractions(prescriptions, items);
    }

    @Test
    void exportsAllConditionsAndPartialMeasurementWithoutBorrowingMetrics() throws Exception {
        var conditions = new ArrayList<ChronicConditionResponse>();
        for (int i = 1; i <= 8; i++) conditions.add(new ChronicConditionResponse(i, 50, "Condition " + i, LocalDate.of(2020, 1, 1), "Vừa", "Saved note", "Active", 300));
        record = record(visit, conditions);
        when(records.getLatestVitals(actor, 7)).thenReturn(new LatestVitalsResponse(7, null, new BigDecimal("95.5"), LocalDateTime.of(2026, 12, 13, 19, 45)));
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("Condition 8", "95,5", "19:45", "13/12/2026");
            assertThat(text).doesNotContain("Mạch:");
        }
    }

    @Test
    void longVietnameseContentSpansPagesWithoutDroppingTheEnd() throws Exception {
        visit = new LatestCompletedVisitResponse(42, 2, "Trần Minh Quân", "Nội tổng quát", visit.scheduledStart(), null,
                null, "Theo dõi triệu chứng đã được ghi nhận. ".repeat(220) + "KẾT THÚC BỆNH SỬ", null,
                "Tăng huyết áp", null, "LỜI DẶN CUỐI", null);
        record = record(visit, List.of());
        byte[] pdf = service.export(actor, 7);
        try (var document = Loader.loadPDF(pdf)) {
            assertThat(document.getNumberOfPages()).isGreaterThan(1);
            assertThat(new PDFTextStripper().getText(document).replaceAll("\\s+", " "))
                    .contains("KẾT THÚC BỆNH SỬ", "LỜI DẶN CUỐI", "Trần Minh Quân");
        }
        Files.createDirectories(Path.of("target/medical-record-pdf"));
        Files.write(Path.of("target/medical-record-pdf/long.pdf"), pdf);
    }

    @Test
    void deniedAccessDoesNotReadFilesOrRecordASuccess() {
        doThrow(new ApiException(ErrorCode.FORBIDDEN)).when(access).requireDoctorId(actor);
        assertThatThrownBy(() -> service.export(actor, 7)).isInstanceOf(ApiException.class);
        verifyNoInteractions(records, users, prescriptions, items, audit);
    }

    @Test
    void doesNotExportAPrescriptionWhosePatientConflictsWithItsAppointment() throws Exception {
        Patient other = Patient.builder().patientId(8).build();
        Prescription rx = Prescription.builder().prescriptionId(16).patient(other).appointmentId(42)
                .startDate(LocalDate.of(2026, 12, 14)).build();
        when(prescriptions.findByAppointmentIdIn(List.of(42))).thenReturn(List.of(rx));
        lenient().when(items.findByPrescriptionPrescriptionIdIn(List.of(16)))
                .thenReturn(List.of(medicine(rx, 3, "OTHER PATIENT MEDICINE", true)));
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            assertThat(new PDFTextStripper().getText(document)).doesNotContain("OTHER PATIENT MEDICINE");
        }
    }

    @Test
    void longMedicineTablesRepeatTheirHeaderAndKeepTheLastMedicine() throws Exception {
        Prescription rx = Prescription.builder().prescriptionId(15).patient(patient).appointmentId(42)
                .startDate(LocalDate.of(2026, 12, 14)).build();
        var lines = new ArrayList<PrescriptionItem>();
        for (int i = 1; i <= 40; i++) lines.add(medicine(rx, i, "Long medicine " + i, true));
        when(prescriptions.findByAppointmentIdIn(List.of(42))).thenReturn(List.of(rx));
        when(items.findByPrescriptionPrescriptionIdIn(List.of(15))).thenReturn(lines);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            assertThat(document.getNumberOfPages()).isGreaterThan(1);
            assertThat(text).contains("Long medicine 40", "Trần Minh Quân");
            assertThat(text.split("Tên thuốc, hàm lượng", -1).length).isGreaterThan(2);
        }
    }

    @Test
    void renderingFailureDoesNotRecordASuccessfulExport() {
        try (MockedStatic<PdfRenderer> renderer = mockStatic(PdfRenderer.class)) {
            renderer.when(() -> PdfRenderer.renderMedicalRecord(anyString())).thenThrow(new IllegalStateException("Test rendering failure"));
            assertThatThrownBy(() -> service.export(actor, 7)).isInstanceOf(IllegalStateException.class);
            verifyNoInteractions(audit);
        }
    }

    @Test
    void exportsPatientAndLatestVisitBeforeAnyRecordIsSaved() throws Exception {
        record = new MedicalRecordResponse(null, 7, null, null, null, null, null, null, List.of(), List.of(), visit);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("NGUYỄN VĂN AN").contains("Tăng huyết áp");
        }
        verify(audit).record(300, "EXPORT_MEDICAL_RECORD", "Patient", 7L, null, "127.0.0.1");
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void alignsCccdWithGenderAndPlacesItOnThePhoneRow(boolean hasBirthDate) throws Exception {
        if (!hasBirthDate) patient.setDateOfBirth(null);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            var glyphs = new ArrayList<TextPosition>();
            new PDFTextStripper() {
                @Override
                protected void writeString(String text, List<TextPosition> positions) throws IOException {
                    glyphs.addAll(positions);
                    super.writeString(text, positions);
                }
            }.getText(document);
            String text = glyphs.stream().map(TextPosition::getUnicode).reduce("", String::concat);
            assertThat(text).contains("CCCD: 012345678901");
            var cccd = glyphs.get(text.indexOf("CCCD:"));
            var gender = glyphs.get(text.indexOf("3. Giới tính:"));
            var phone = glyphs.get(text.indexOf("5. Số điện thoại:"));
            assertThat(cccd.getXDirAdj()).isCloseTo(gender.getXDirAdj(), within(0.2f));
            assertThat(cccd.getYDirAdj()).isCloseTo(phone.getYDirAdj(), within(0.2f));
        }
    }

    @Test
    void rendersMissingCccdAsUnrecorded() throws Exception {
        users.findById(600).orElseThrow().setCccd(null);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            assertThat(new PDFTextStripper().getText(document)).contains("CCCD: Chưa ghi nhận");
        }
    }

    @ParameterizedTest
    @CsvSource({"Mild, Nhẹ", "Moderate, Vừa", "Severe, Nặng", "Nhẹ, Nhẹ", "Vừa, Vừa", "Nặng, Nặng"})
    void rendersConditionSeverityInVietnameseWithoutChangingItsStoredValue(String stored, String label) throws Exception {
        record = record(visit, List.of(new ChronicConditionResponse(1, 50, "Test condition", null,
                stored, null, "Active", 300)));
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            assertThat(new PDFTextStripper().getText(document)).contains("Mức độ: " + label);
            assertThat(record.chronicConditions().getFirst().severity()).isEqualTo(stored);
        }
    }

    private MedicalRecordResponse record(LatestCompletedVisitResponse latest, List<ChronicConditionResponse> conditions) {
        return new MedicalRecordResponse(50, 7, null, "Penicillin", "Chẩn đoán đã lưu", null, null, 300, conditions, List.of(), latest);
    }

    private PrescriptionItem medicine(Prescription rx, int id, String name, boolean current) {
        return PrescriptionItem.builder().itemId(id).prescription(rx).medicineName(name).dosage("1").unit("Viên")
                .frequencyPerDay(1).scheduleTimes("09:00").durationDays(7).instructions("Uống sau ăn").current(current).build();
    }
}
