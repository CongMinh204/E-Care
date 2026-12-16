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
                "Ăn nhạt <ít muối> & nghỉ ngơi", LocalDate.of(2026, 12, 28), null);
        record = record(visit, List.of());
        lenient().when(records.getMedicalRecord(actor, 7)).thenAnswer(inv -> record);
    }

    @Test
    void preservesSavedBloodTypeHeightAndPersonalHistoryShownOnTheWeb() throws Exception {
        record = new MedicalRecordResponse(50, 7, "O+", "Penicillin", "Saved previous diagnosis",
                new BigDecimal("165.3"), new BigDecimal("62.4"), 300, List.of(), List.of(), visit, null);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            assertThat(text).contains("Nhóm máu đã lưu: O+", "Chiều cao đã lưu: 165,3 cm");
            String personalHistory = text.substring(text.indexOf("+ Bản thân:"), text.indexOf("+ Gia đình:"));
            assertThat(personalHistory).contains("Dị ứng: Penicillin", "Chẩn đoán trước đây: Saved previous diagnosis");
            assertThat(personalHistory).doesNotContain(patient.getHealthBackground());
            assertThat(text).contains(patient.getHealthBackground());
        }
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
            var glyphs = glyphs(document);
            String text = joined(glyphs);
            int label = text.indexOf("Họ và tên (In hoa):");
            int value = text.indexOf("NGUYỄN VĂN AN");
            assertThat(label).isGreaterThanOrEqualTo(0);
            assertThat(value).isGreaterThan(label);
            assertThat(glyphs.subList(label, label + "Họ và tên (In hoa):".length())).allSatisfy(glyph -> {
                assertThat(glyph.getFont().getName()).doesNotContain("Bold");
                assertThat(glyph.getFontSize()).isCloseTo(10.8f, within(0.01f));
            });
            assertThat(glyphs.subList(value, value + "NGUYỄN VĂN AN".length()))
                    .allSatisfy(glyph -> assertThat(glyph.getFont().getName()).contains("Bold"));
        }
    }

    @Test
    void exportsSavedVietnameseRecordAndChosenVisit() throws Exception {
        Prescription rx = Prescription.builder().prescriptionId(15).patient(patient).appointmentId(42).startDate(LocalDate.of(2026, 12, 14)).build();
        PrescriptionItem current = medicine(rx, 1, "Amlodipine 5 mg", true);
        PrescriptionItem retired = medicine(rx, 2, "Retired medicine", false);
        when(prescriptions.findByAppointmentIdIn(List.of(42))).thenReturn(List.of(rx));
        when(items.findByPrescriptionPrescriptionIdIn(List.of(15))).thenReturn(List.of(current, retired));
        byte[] pdf = service.export(actor, 7);
        try (var document = Loader.loadPDF(pdf)) {
            assertThat(new String(pdf, 0, 5)).isEqualTo("%PDF-");
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("NGUYỄN VĂN AN", "Đau đầu ba ngày", "Tim đều",
                    "Amlodipine 5 mg", "20/12/2026", "Ăn nhạt <ít muối> & nghỉ ngơi", "Trần Minh Quân");
            assertThat(text).doesNotContain("Retired medicine", "Bác sĩ phụ trách:", "Bác sĩ khám:");
            assertThat(text.indexOf("Điện thoại số:")).isGreaterThan(text.indexOf("Nguyễn Thị Hà"));
        }
        Files.createDirectories(Path.of("target/medical-record-pdf"));
        Files.write(Path.of("target/medical-record-pdf/ordinary.pdf"), pdf);
        verify(audit).record(300, "EXPORT_MEDICAL_RECORD", "MedicalRecord", 50L, null, "127.0.0.1");
    }

    @Test
    void retainsEverySourceFieldForAnEmptyRecord() throws Exception {
        record = new MedicalRecordResponse(null, 7, null, null, null, null, null, null, null, List.of(), null, null);
        patient.setDateOfBirth(null);
        patient.setGender(null);
        patient.setAddress(null);
        patient.setEmergencyContact(null);
        patient.setHealthBackground(null);
        users.findById(600).orElseThrow().setCccd(null);
        byte[] pdf = service.export(actor, 7);
        try (var document = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            assertThat(text).contains("TT Y tế:", "Chăm Sóc Sức Khỏe Người Cao Tuổi", "Bệnh viện:", "BỆNH ÁN NGOẠI TRÚ", "KHOA:", "MS: 15/BV-01",
                    "Số ngoại trú:", "Số lưu trữ:", "I. HÀNH CHÍNH", "1. Họ và tên (In hoa):", "2. Sinh ngày:", "Tuổi",
                    "3. Giới:", "1. Nam", "2. Nữ", "4. Nghề nghiệp:", "5. Dân tộc:", "6. Ngoại kiều:",
                    "7. Địa chỉ:", "Số nhà:", "Thôn, phố:", "Xã, phường:", "Huyện (Q, Tx):", "Tỉnh, thành phố:",
                    "Mã huyện", "Mã tỉnh", "8. Nơi làm việc:", "9. Đối tượng:", "1. BHYT", "2. Thu phí", "3. Miễn", "4. Khác",
                    "10. BHYT giá trị đến ngày", "Số thẻ BHYT", "11. Họ tên, địa chỉ người nhà khi cần báo tin:",
                    "Điện thoại số:", "12. Đến khám bệnh lúc:", "13. Số điện thoại người bệnh:", "CCCD:",
                    "14. Chẩn đoán của nơi giới thiệu: Không có", "1. Y tế", "2. Tự đến", "II. LÝ DO VÀO VIỆN",
                    "III. HỎI BỆNH", "1. Quá trình bệnh lý:", "2. Tiền sử bệnh:", "+ Bản thân:", "+ Gia đình:",
                    "IV. KHÁM BỆNH", "1. Toàn thân:", "2. Các bộ phận:", "Mạch:", "SpO₂:", "Nhiệt độ:", "Huyết áp:", "Nhịp thở:", "Cân nặng:",
                    "3. Tóm tắt kết quả cận lâm sàng:", "4. Chẩn đoán ban đầu:", "5. Đã xử lý (thuốc, chăm sóc):",
                    "6. Chẩn đoán khi ra viện:", "Mã", "7. Điều trị ngoại trú từ ngày", "đến ngày", "Giám đốc bệnh viện", "Bác sỹ khám bệnh",
                    "TỔNG KẾT BỆNH ÁN", "1. Quá trình bệnh lý và diễn biến lâm sàng:",
                    "2. Tóm tắt kết quả xét nghiệm cận lâm sàng có giá trị chẩn đoán:", "3. Chẩn đoán ra viện:", "- Bệnh chính:", "- Bệnh kèm theo (nếu có):",
                    "4. Phương pháp điều trị:", "5. Tình trạng người bệnh ra viện:", "6. Hướng điều trị và các chế độ tiếp theo:",
                    "Hồ sơ, phim, ảnh", "Loại", "Số tờ", "X-quang", "CT Scanner", "Siêu âm", "Xét nghiệm", "Khác", "Toàn bộ hồ sơ",
                    "Người giao hồ sơ", "Người nhận hồ sơ", "Bác sỹ điều trị", "(Ký, ghi rõ họ tên)");
            assertThat(text).doesNotContain("Chưa ghi nhận", "Đã xuất viện", "Nội tổng quát", "null");
            assertThat(text.indexOf("IV. KHÁM BỆNH")).isLessThan(text.indexOf("THÔNG TIN BỔ SUNG"));
            assertThat(text.indexOf("THÔNG TIN BỔ SUNG")).isLessThan(text.indexOf("TỔNG KẾT BỆNH ÁN"));
            assertThat(text.indexOf("13. Số điện thoại người bệnh:")).isLessThan(text.indexOf("14. Chẩn đoán"));
            assertThat(text.indexOf("CCCD:")).isBetween(text.indexOf("13. Số điện thoại"), text.indexOf("14. Chẩn đoán"));
            assertThat(document.getNumberOfPages()).isGreaterThanOrEqualTo(2);
        }
        savePdf("empty.pdf", pdf);
        verifyNoInteractions(prescriptions, items);
    }

    @Test
    void approvedReferralDefaultsAndUnknownDemographics() throws Exception {
        record = record(null, List.of());
        patient.setGender(null);
        patient.setEmergencyContact("Contact information not supplied");
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            var glyphs = glyphs(document);
            String text = joined(glyphs);
            assertThat(text).contains("Nguyễn Thị Hà, Hà Nội", "14. Chẩn đoán của nơi giới thiệu: Không có")
                    .doesNotContain("Contact information not supplied");
            float y = glyphs.get(text.indexOf("14. Chẩn đoán")).getYDirAdj();
            for (String label : List.of("Không có", "1. Y tế", "2. Tự đến")) {
                assertThat(glyphs.get(text.indexOf(label)).getYDirAdj()).isCloseTo(y, within(0.2f));
            }
            assertThat(text).doesNotContain("Điện thoại số: 0900000101", "Chưa ghi nhận");
            assertThat(text.chars().filter(c -> c == '×').count()).isEqualTo(1);
            assertThat(text).contains("× 2. Tự đến");
        }
    }

    @Test
    void exportsAllConditionsWithoutAddingWatchMeasurements() throws Exception {
        var conditions = new ArrayList<ChronicConditionResponse>();
        for (int i = 1; i <= 10; i++) conditions.add(new ChronicConditionResponse(i, 50, "Bệnh đã lưu " + i,
                i % 2 == 0 ? null : LocalDate.of(2020, 1, 1), i % 3 == 0 ? null : "Moderate",
                i == 10 ? "Ghi chú cuối <b>không phải HTML</b> & giữ nguyên" : null,
                i % 2 == 0 ? "Resolved" : "Active", 300));
        record = record(visit, conditions);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("Đang theo dõi", "Đã ổn định",
                    "Ghi chú cuối <b>không phải HTML</b> & giữ nguyên", "Mức độ: Vừa");
            for (int i = 1; i <= 10; i++) assertThat(text).contains("Bệnh đã lưu " + i);
            String examination = text.substring(text.indexOf("IV. KHÁM BỆNH"), text.indexOf("THÔNG TIN BỔ SUNG"));
            assertThat(examination).doesNotContain("95,5", "19:45", "13/12/2026");
            assertThat(text).contains("Mạch:", "Nhịp thở:");
        }
    }

    @Test
    void longVietnameseContentSpansPagesWithoutDroppingTheEnd() throws Exception {
        visit = new LatestCompletedVisitResponse(42, 2, "Trần Minh Quân", "Nội tổng quát", visit.scheduledStart(), null,
                null, "Theo dõi triệu chứng đã được ghi nhận. ".repeat(220) + "KẾT THÚC BỆNH SỬ", null,
                "Tăng huyết áp", null, "LỜI DẶN CUỐI", null, null);
        var conditions = new ArrayList<ChronicConditionResponse>();
        for (int i = 1; i <= 10; i++) conditions.add(new ChronicConditionResponse(i, 50, "Bệnh mạn tính " + i,
                null, "Mild", "Ghi chú dài có tiếng Việt & <ký hiệu>. ".repeat(35) + "CUỐI GHI CHÚ " + i,
                i % 2 == 0 ? "Resolved" : "Active", 300));
        record = record(visit, conditions);
        byte[] pdf = service.export(actor, 7);
        try (var document = Loader.loadPDF(pdf)) {
            assertThat(document.getNumberOfPages()).isGreaterThan(3);
            assertThat(new PDFTextStripper().getText(document).replaceAll("\\s+", " "))
                    .contains("KẾT THÚC BỆNH SỬ", "LỜI DẶN CUỐI", "Trần Minh Quân", "CUỐI GHI CHÚ 10",
                            "Toàn bộ hồ sơ", "Người nhận hồ sơ", "Bác sỹ điều trị", "Ghi chú dài có tiếng Việt & <ký hiệu>");
            assertContentFitsPages(document);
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
        byte[] pdf = service.export(actor, 7);
        try (var document = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            assertThat(document.getNumberOfPages()).isGreaterThan(3);
            assertThat(text).contains("Long medicine 40", "Trần Minh Quân", "Toàn bộ hồ sơ", "Người nhận hồ sơ", "Bác sỹ điều trị");
            assertThat(text.split("Tên thuốc, hàm lượng", -1).length).isGreaterThan(2);
            assertContentFitsPages(document);
        }
        savePdf("medicines.pdf", pdf);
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
        record = new MedicalRecordResponse(null, 7, null, null, null, null, null, null, List.of(), List.of(), visit, null);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("NGUYỄN VĂN AN").contains("Tăng huyết áp");
        }
        verify(audit).record(300, "EXPORT_MEDICAL_RECORD", "Patient", 7L, null, "127.0.0.1");
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void placesCccdBesidePatientPhoneAndBeforeReferral(boolean hasBirthDate) throws Exception {
        if (!hasBirthDate) patient.setDateOfBirth(null);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            var glyphs = glyphs(document);
            String text = joined(glyphs);
            assertThat(text).contains("CCCD: 012345678901");
            var cccd = glyphs.get(text.indexOf("CCCD:"));
            var phone = glyphs.get(text.indexOf("13. Số điện thoại người bệnh:"));
            assertThat(cccd.getXDirAdj()).isGreaterThan(phone.getXDirAdj());
            assertThat(text.indexOf("CCCD:")).isLessThan(text.indexOf("14. Chẩn đoán"));
            assertThat(cccd.getYDirAdj()).isCloseTo(phone.getYDirAdj(), within(0.2f));
        }
    }

    @Test
    void missingCccdHasABlankValue() throws Exception {
        users.findById(600).orElseThrow().setCccd(null);
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            assertThat(new PDFTextStripper().getText(document)).contains("CCCD:").doesNotContain("Chưa ghi nhận");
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

    @Test
    void retainsTheTwoRowsOfBlankDiagnosisCodeBoxesInTheSummary() {
        String html = MedicalRecordPdfTemplate.render(patient, users.findById(600).orElseThrow(), record,
                List.of(), Clock.fixed(Instant.parse("2026-12-14T02:30:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
        String summary = html.substring(html.indexOf("TỔNG KẾT BỆNH ÁN"));
        assertThat(summary.split("class=\"box\"", -1).length - 1).isEqualTo(8);
    }

    @Test
    void examinationNumbersComeFromTheSelectedVisit() throws Exception {
        visit = new LatestCompletedVisitResponse(42, 2, "Trần Minh Quân", "Nội tổng quát", visit.scheduledStart(),
                visit.checkInTime(), visit.reason(), visit.symptoms(), visit.findings(), visit.diagnosis(),
                visit.conclusion(), visit.advice(), visit.suggestedReexamDate(),
                new CompletedVisitVitalsResponse(83, 126, 81, new BigDecimal("36.7"), new BigDecimal("96.2"),
                        LocalDateTime.of(2026, 12, 14, 9, 20)));
        record = new MedicalRecordResponse(50, 7, null, "Penicillin", "Chẩn đoán đã lưu", null,
                new BigDecimal("62.4"), 300, List.of(), List.of(), visit, null);
        byte[] pdf = service.export(actor, 7);
        try (var document = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            String examination = text.substring(text.indexOf("IV. KHÁM BỆNH"), text.indexOf("THÔNG TIN BỔ SUNG"));
            assertThat(examination).contains("83", "126 / 81", "36,7", "SpO₂: 96,2 %", "62,4");
            assertThat(examination.indexOf("Mạch:")).isLessThan(examination.indexOf("SpO₂:"));
            assertThat(examination.indexOf("SpO₂:")).isLessThan(examination.indexOf("Nhiệt độ:"));
            assertThat(examination).doesNotContain("145", "92,5", "13:07", "16/12/2026", "Chỉ số tại lần khám:",
                    "Cân nặng lấy từ hồ sơ đã lưu.", "SpO₂ tại lần khám:");
            assertThat(text).doesNotContain("Chỉ số gần nhất từ đồng hồ", "Đo lúc:");
            assertContentFitsPages(document);
        }
        savePdf("visit-vitals.pdf", pdf);
    }

    @Test
    void partialVisitMeasurementsStayPartialWithoutOtherSources() throws Exception {
        visit = new LatestCompletedVisitResponse(42, 2, null, null, visit.scheduledStart(), null, null, null, null,
                null, null, null, null,
                new CompletedVisitVitalsResponse(null, 127, null, null, null, LocalDateTime.of(2026, 12, 14, 8, 10)));
        record = record(visit, List.of());
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            String examination = text.substring(text.indexOf("IV. KHÁM BỆNH"), text.indexOf("THÔNG TIN BỔ SUNG"));
            assertThat(examination).contains("Mạch: lần/phút", "SpO₂: %", "Huyết áp: 127 / mmHg", "Nhiệt độ: °C", "Nhịp thở: lần/phút", "Cân nặng: kg");
            assertThat(examination).doesNotContain("145", "92,5", "SpO₂ tại lần khám:", "Cân nặng lấy từ hồ sơ đã lưu");
        }
    }

    @Test
    void keepsUnsupportedNarrowFieldsAndDischargeFactsBlank() throws Exception {
        patient.setAddress("123 Địa chỉ nguyên văn, Phường Một, Thành phố Hai");
        patient.setHealthBackground("Tiền sử chung KHÔNG PHÂN LOẠI");
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            String structuredAddress = text.substring(text.indexOf("7. Địa chỉ:"), text.indexOf("Địa chỉ đã ghi nhận:"));
            assertThat(structuredAddress).doesNotContain("123", "Phường Một", "Thành phố Hai");
            String structuredHistory = text.substring(text.indexOf("+ Bản thân:"), text.indexOf("Tiền sử bệnh đã ghi nhận:"));
            assertThat(structuredHistory).doesNotContain("KHÔNG PHÂN LOẠI");
            String generalAndOrgan = text.substring(text.indexOf("1. Toàn thân:"), text.indexOf("Khám lâm sàng đã ghi nhận:"));
            assertThat(generalAndOrgan).doesNotContain("Tim đều");
            String summary = text.substring(text.indexOf("TỔNG KẾT BỆNH ÁN"));
            assertThat(summary).doesNotContain("Tăng huyết áp", "Điều trị ngoại trú", "Ăn nhạt", "Trần Minh Quân", "28/12/2026");
            String header = text.substring(0, text.indexOf("I. HÀNH CHÍNH"));
            assertThat(header).contains("TT Y tế:", "Chăm Sóc Sức Khỏe Người Cao Tuổi", "KHOA: Nội tổng quát");
            assertThat(header).doesNotContain("42", "50");
        }
    }

    @Test
    void exportDoesNotReadOrIncludeWatchMeasurements() throws Exception {
        lenient().when(records.getLatestVitals(actor, 7)).thenThrow(new IllegalStateException("Watch read failed"));
        try (var document = Loader.loadPDF(service.export(actor, 7))) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("Mạch:", "SpO₂:", "Nhiệt độ:", "Huyết áp:");
            assertThat(text).doesNotContain("Chỉ số gần nhất từ đồng hồ", "Đo lúc:");
        }
        verify(records, never()).getLatestVitals(actor, 7);
    }

    private static void assertContentFitsPages(org.apache.pdfbox.pdmodel.PDDocument document) throws IOException {
        for (var glyph : glyphs(document)) {
            assertThat(glyph.getXDirAdj()).isGreaterThanOrEqualTo(36f);
            assertThat(glyph.getXDirAdj() + glyph.getWidthDirAdj()).isLessThan(560f);
            assertThat(glyph.getYDirAdj()).isBetween(25f, 835f);
            assertThat(glyph.getFont().isEmbedded()).isTrue();
            assertThat(glyph.getFont().getName()).contains("LiberationSerif");
        }
        var stripper = new PDFTextStripper();
        for (int page = 1; page <= document.getNumberOfPages(); page++) {
            stripper.setStartPage(page);
            stripper.setEndPage(page);
            assertThat(stripper.getText(document).replaceAll("Trang \\d+/\\d+", "").trim()).isNotEmpty();
        }
    }

    private static void savePdf(String name, byte[] pdf) throws IOException {
        Files.createDirectories(Path.of("target/medical-record-pdf"));
        Files.write(Path.of("target/medical-record-pdf", name), pdf);
    }

    private static List<TextPosition> glyphs(org.apache.pdfbox.pdmodel.PDDocument document) throws IOException {
        var glyphs = new ArrayList<TextPosition>();
        new PDFTextStripper() {
            @Override
            protected void writeString(String text, List<TextPosition> positions) throws IOException {
                glyphs.addAll(positions);
                super.writeString(text, positions);
            }
        }.getText(document);
        return glyphs;
    }

    private static String joined(List<TextPosition> glyphs) {
        return glyphs.stream().map(TextPosition::getUnicode).reduce("", String::concat);
    }

    private MedicalRecordResponse record(LatestCompletedVisitResponse latest, List<ChronicConditionResponse> conditions) {
        return new MedicalRecordResponse(50, 7, null, "Penicillin", "Chẩn đoán đã lưu", null, null, 300, conditions, List.of(), latest,
                new PrimaryFamilyContactResponse("Nguyễn Thị Hà", "Hà Nội", "0900000102"));
    }

    @Test
    void item11UsesStructuredPrimaryContact() throws Exception {
        patient.setEmergencyContact("Legacy person. Điện thoại: 0900000199");
        record = withContact(new PrimaryFamilyContactResponse("Trần Thị Mai", "Đà Nẵng", "0900000103"));
        byte[] pdf = service.export(actor, 7);
        assertThat(contactText(pdf)).contains("Trần Thị Mai, Đà Nẵng", "0900000103")
                .doesNotContain("Legacy person", "0900000199", "0900000101", "Thành phố Hồ Chí Minh");
        savePdf("primary-contact.pdf", pdf);
    }

    @Test
    void item11StaysBlankWithoutPrimaryDespiteLegacyEmergencyString() throws Exception {
        patient.setEmergencyContact("Legacy person. Điện thoại: 0900000199");
        record = withContact(null);
        assertThat(contactText(service.export(actor, 7))).isEqualTo(
                "11. Họ tên, địa chỉ người nhà khi cần báo tin: Điện thoại số: ");
    }

    @Test
    void item11EscapesLongPartialContactDetails() throws Exception {
        record = withContact(new PrimaryFamilyContactResponse(null, "Địa chỉ phường <Mới> & ghi chú. ".repeat(32) + "ENDREL", null));
        byte[] pdf = service.export(actor, 7);
        assertThat(contactText(pdf)).contains("Địa chỉ phường <Mới> & ghi chú.", "ENDREL")
                .doesNotContain(": ,", "0900000102", "Nguyễn Thị Hà");
        try (var document = Loader.loadPDF(pdf)) { assertContentFitsPages(document); }
        savePdf("primary-contact-long.pdf", pdf);
    }

    @Test
    void failedContactReadDoesNotExportOrAuditSuccess() {
        when(records.getMedicalRecord(actor, 7)).thenThrow(new org.springframework.dao.DataAccessResourceFailureException("Test unavailable"));
        assertThatThrownBy(() -> service.export(actor, 7)).isInstanceOf(org.springframework.dao.DataAccessResourceFailureException.class);
        verifyNoInteractions(audit, users, prescriptions, items);
    }

    private MedicalRecordResponse withContact(PrimaryFamilyContactResponse contact) {
        return new MedicalRecordResponse(record.medicalRecordId(), record.patientId(), record.bloodType(), record.allergies(),
                record.pastDiagnoses(), record.heightCm(), record.weightKg(), record.updatedBy(), record.chronicConditions(),
                record.appointments(), record.latestCompletedVisit(), contact);
    }

    private String contactText(byte[] pdf) throws IOException {
        try (var document = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(document).replaceAll("\\s+", " ");
            return text.substring(text.indexOf("11. Họ tên"), text.indexOf("12. Đến khám"));
        }
    }

    private PrescriptionItem medicine(Prescription rx, int id, String name, boolean current) {
        return PrescriptionItem.builder().itemId(id).prescription(rx).medicineName(name).dosage("1").unit("Viên")
                .frequencyPerDay(1).scheduleTimes("09:00").durationDays(7).instructions("Uống sau ăn").current(current).build();
    }
}
