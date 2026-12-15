package com.ecare.backend.service;

import com.ecare.backend.dto.medicalrecord.*;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PrescriptionItemRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import com.ecare.backend.repository.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

@Service
@RequiredArgsConstructor
public class MedicalRecordPdfService {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter ARRIVAL = DateTimeFormatter.ofPattern("HH 'giờ' mm 'phút, ngày' d 'tháng' M 'năm' yyyy'.'");

    private final PatientAccessService patientAccessService;
    private final MedicalRecordService medicalRecordService;
    private final UserRepository userRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final PrescriptionItemRepository prescriptionItemRepository;
    private final AuditLogService auditLogService;
    private final Clock clinicClock;

    @Transactional(readOnly = true)
    public byte[] export(CurrentActor actor, Integer patientId) {
        patientAccessService.requireDoctorId(actor);
        var record = medicalRecordService.getMedicalRecord(actor, patientId);
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        User user = userRepository.findById(patient.getUserId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient account not found"));
        var vitals = medicalRecordService.getLatestVitals(actor, patientId);
        var visit = record.latestCompletedVisit();
        List<PrescriptionItem> medicines = List.of();
        if (visit != null) {
            var prescriptions = prescriptionRepository.findByAppointmentIdIn(List.of(visit.appointmentId())).stream()
                    .filter(p -> patientId.equals(p.getPatient().getPatientId())).toList();
            if (!prescriptions.isEmpty()) {
                var ids = prescriptions.stream().map(p -> p.getPrescriptionId()).toList();
                medicines = prescriptionItemRepository.findByPrescriptionPrescriptionIdIn(ids).stream()
                        .filter(PrescriptionItem::isCurrent)
                        .sorted(Comparator.comparing(PrescriptionItem::getItemId)).toList();
            }
        }
        byte[] pdf = PdfRenderer.renderMedicalRecord(html(patient, user, record, vitals, medicines));
        // Before a record is saved the export still has the patient's details and latest visit.
        if (record.medicalRecordId() == null) {
            auditLogService.record(actor.userId(), "EXPORT_MEDICAL_RECORD", "Patient",
                    patientId.longValue(), null, actor.ipAddress());
        } else {
            auditLogService.record(actor.userId(), "EXPORT_MEDICAL_RECORD", "MedicalRecord",
                    record.medicalRecordId().longValue(), null, actor.ipAddress());
        }
        return pdf;
    }

    private String html(Patient patient, User user, MedicalRecordResponse record,
                        LatestVitalsResponse vitals, List<PrescriptionItem> medicines) {
        var visit = record.latestCompletedVisit();
        StringBuilder h = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?><html><head><style>");
        h.append(CSS).append("</style></head><body><table class=\"head\"><tr>")
                .append("<td class=\"facility\">TRUNG TÂM CHĂM SÓC<br/><b>NGƯỜI CAO TUỔI E-CARE</b></td>")
                .append("<td class=\"title\"><h1>BỆNH ÁN NGOẠI TRÚ</h1>");
        if (visit != null && present(visit.specialty())) {
            h.append("<p>Chuyên khoa: <b>").append(esc(visit.specialty())).append("</b></p>");
        }
        h.append("</td><td class=\"visit-date\">");
        if (visit != null) h.append("Ngày khám:<br/><b>").append(visit.scheduledStart().format(DATE)).append("</b>");
        h.append("</td></tr></table><div class=\"rule\"></div><h2>I. HÀNH CHÍNH</h2>")
                .append(adminField("1. Họ và tên", user.getFullName().toUpperCase(Locale.forLanguageTag("vi-VN")), true));
        h.append("<table class=\"info\"><tr><td>");
        if (patient.getDateOfBirth() != null) {
            h.append(adminField("2. Sinh ngày", patient.getDateOfBirth().format(DATE), true));
        }
        h.append("</td><td>");
        if (patient.getDateOfBirth() != null) {
            int age = Period.between(patient.getDateOfBirth(), LocalDate.now(clinicClock.withZone(AppointmentService.CLINIC_ZONE))).getYears();
            h.append(adminField("Tuổi", Integer.toString(age), true));
        }
        h.append("</td><td>").append(adminField("3. Giới tính", gender(patient.getGender()), true))
                .append("</td></tr></table>")
                .append(adminField("4. Địa chỉ", patient.getAddress(), false))
                .append("<table class=\"info\"><tr><td>")
                .append(adminField("5. Số điện thoại", user.getPhone(), false))
                .append("</td><td></td><td>")
                .append(adminField("CCCD", present(user.getCccd()) ? user.getCccd() : "Chưa ghi nhận", false))
                .append("</td></tr></table>");
        if (present(patient.getEmergencyContact())) {
            String contact = patient.getEmergencyContact();
            int phone = contact.indexOf("Điện thoại:");
            if (phone >= 0) {
                h.append("<table class=\"contact\"><tr><td>").append(adminField("6. Người nhà khi cần báo tin", contact.substring(0, phone).trim(), false))
                        .append("</td><td>").append(adminField("Điện thoại", contact.substring(phone + "Điện thoại:".length()).trim(), false))
                        .append("</td></tr></table>");
            } else h.append(adminField("6. Người nhà khi cần báo tin", contact, false));
        }
        if (visit != null && visit.checkInTime() != null) {
            h.append(adminField("7. Đến khám bệnh lúc", visit.checkInTime().format(ARRIVAL), true));
        }
        h.append("<table class=\"referral\"><tr><td>8. Chẩn đoán của nơi giới thiệu: Không có</td>")
                .append("<td><span class=\"choice\"></span> Y tế&#160;&#160;&#160;")
                .append("<span class=\"choice\"><span class=\"selected\"></span></span> Tự đến</td></tr></table>");
        if (visit != null && present(visit.reason())) h.append("<h2>II. LÝ DO ĐI KHÁM</h2>").append(field(null, visit.reason()));

        StringBuilder history = new StringBuilder();
        if (visit != null) history.append(field("Quá trình bệnh lý", visit.symptoms()));
        history.append(field("Tiền sử bệnh", patient.getHealthBackground()))
                .append(field("Dị ứng cần lưu ý", record.allergies()))
                .append(field("Các chẩn đoán trước đây", record.pastDiagnoses()));
        if (!record.chronicConditions().isEmpty()) {
            history.append("<p><b>Bệnh mạn tính:</b></p>");
            for (var condition : record.chronicConditions()) {
                history.append("<p class=\"condition\"><b>").append(esc(condition.conditionName())).append("</b>");
                if (condition.diagnosedDate() != null) history.append(" - Chẩn đoán: ").append(condition.diagnosedDate().format(DATE));
                if (present(condition.status())) history.append(" - ").append(esc("Active".equals(condition.status()) ? "Đang theo dõi" : "Resolved".equals(condition.status()) ? "Đã ổn định" : condition.status()));
                if (present(condition.severity())) history.append(" - Mức độ: ").append(esc(severityLabel(condition.severity())));
                if (present(condition.notes())) history.append("<br/>").append(multiline(condition.notes()));
                history.append("</p>");
            }
        }
        if (!history.isEmpty()) h.append("<h2>III. HỎI BỆNH</h2>").append(history);

        StringBuilder examination = new StringBuilder();
        if (visit != null) examination.append(field("Khám lâm sàng", visit.findings()));
        if (vitals != null && (vitals.heartRate() != null || vitals.spo2() != null)) {
            examination.append("<table class=\"vitals\"><tr>");
            if (vitals.heartRate() != null) examination.append("<td><b>Mạch:</b> ").append(vitals.heartRate()).append(" lần/phút</td>");
            if (vitals.spo2() != null) examination.append("<td><b>SpO₂:</b> ").append(number(vitals.spo2())).append("%</td>");
            examination.append("<td>Đo lúc ").append(vitals.measuredAt().format(TIME)).append("<br/>ngày ")
                    .append(vitals.measuredAt().format(DATE)).append("</td></tr></table>");
        }
        if (visit != null) examination.append(field("Chẩn đoán", visit.diagnosis()));
        if (!examination.isEmpty()) h.append("<h2>IV. KHÁM BỆNH</h2>").append(examination);

        boolean treatment = visit != null && (present(visit.conclusion()) || present(visit.advice()) || visit.suggestedReexamDate() != null);
        if (!medicines.isEmpty() || treatment) h.append("<h2>TỔNG KẾT BỆNH ÁN</h2>");
        if (!medicines.isEmpty()) {
            h.append("<p><b>Phương pháp điều trị:</b> Dùng thuốc theo đơn của lần khám.</p>")
                    .append("<table class=\"medicines\"><thead><tr><th class=\"index\">STT</th><th>Tên thuốc, hàm lượng</th>")
                    .append("<th>Liều và cách dùng</th><th>Thời gian dùng</th></tr></thead><tbody>");
            int index = 1;
            for (var medicine : medicines) {
                LocalDate start = medicine.getPrescription().getStartDate();
                LocalDate end = start.plusDays(medicine.getDurationDays() - 1L);
                h.append("<tr><td class=\"index\">").append(index++).append("</td><td><b>").append(esc(medicine.getMedicineName()))
                        .append("</b></td><td>").append(esc(medicine.getDosage())).append(' ').append(esc(medicine.getUnit()))
                        .append("/lần, ").append(esc(medicine.getScheduleTimes()));
                if (present(medicine.getInstructions())) h.append("<br/>").append(multiline(medicine.getInstructions()));
                h.append("</td><td>").append(start.format(DATE)).append(" - ").append(end.format(DATE))
                        .append("<br/>").append(medicine.getDurationDays()).append(" ngày</td></tr>");
            }
            h.append("</tbody></table>");
        }
        if (treatment) {
            h.append("<p class=\"treatment\"><b>Hướng điều trị và các chế độ tiếp theo:</b></p>")
                    .append(field(null, visit.conclusion())).append(field(null, visit.advice()));
            if (visit.suggestedReexamDate() != null) h.append(field("Ngày tái khám đề nghị", visit.suggestedReexamDate().format(DATE)));
        }
        if (visit != null && present(visit.doctorName())) {
            LocalDate date = visit.scheduledStart().toLocalDate();
            h.append("<table class=\"signature\"><tr><td></td><td><i>Ngày ").append(date.getDayOfMonth())
                    .append(" tháng ").append(date.getMonthValue()).append(" năm ").append(date.getYear())
                    .append("</i><br/><b>BÁC SĨ KHÁM BỆNH</b><br/><i>(Ký, ghi rõ họ tên)</i>")
                    .append("<div class=\"signature-space\"></div><b>").append(esc(visit.doctorName())).append("</b></td></tr></table>");
        }
        return h.append("</body></html>").toString();
    }

    private static String field(String label, String value) {
        if (!present(value)) return "";
        return "<p>" + (label == null ? "" : "<b>" + esc(label) + ":</b> ") + multiline(value) + "</p>";
    }

    private static String adminField(String label, String value, boolean boldValue) {
        if (!present(value)) return "";
        return "<p>" + esc(label) + ": " + (boldValue ? "<b>" : "") + multiline(value)
                + (boldValue ? "</b>" : "") + "</p>";
    }

    private static String gender(String value) {
        if ("Male".equals(value)) return "Nam";
        if ("Female".equals(value)) return "Nữ";
        return value;
    }

    private static String severityLabel(String value) {
        return switch (value.trim().toLowerCase(Locale.ROOT)) {
            case "mild" -> "Nhẹ";
            case "moderate" -> "Vừa";
            case "severe" -> "Nặng";
            default -> value;
        };
    }

    private static String number(BigDecimal value) { return value.stripTrailingZeros().toPlainString().replace('.', ','); }
    private static boolean present(String value) { return value != null && !value.isBlank(); }
    private static String esc(String value) { return HtmlUtils.htmlEscape(value, "UTF-8").replace("&nbsp;", "&#160;"); }
    private static String multiline(String value) { return esc(value).replace("\r\n", "\n").replace("\n", "<br/>"); }

    private static final String CSS = """
            @page { size: A4; margin: 40pt; @bottom-center { content: 'Trang ' counter(page) '/' counter(pages); font-family: 'Body'; font-size: 9pt; } }
            body { margin: 0; font-family: 'Body'; font-size: 10.8pt; line-height: 14pt; color: #000; }
            p { margin: 0 0 3pt; }
            h1 { font-size: 16pt; line-height: 21pt; margin: 0; white-space: nowrap; }
            h2 { font-size: 10.8pt; margin: 7pt 0 6pt; page-break-after: avoid; }
            table { width: 100%; border-collapse: collapse; }
            .head td { vertical-align: top; }
            .facility { width: 27%; font-size: 10.3pt; }
            .title { width: 57%; text-align: center; }
            .title p { font-size: 10.3pt; margin: 5pt 0 0; }
            .visit-date { width: 16%; text-align: right; font-size: 10.3pt; }
            .rule { border-bottom: .6pt solid #000; margin: 10pt 0 0; }
            .info td { width: 46%; vertical-align: top; }
            .info td+td { width: 20%; }
            .info td+td+td { width: 34%; }
            .contact td { width: 66%; vertical-align: top; }
            .contact td+td { width: 34%; padding-left: 12pt; }
            .referral { margin-top: 6pt; }
            .referral td+td { text-align: right; white-space: nowrap; }
            .choice { display: inline-block; width: 7pt; height: 7pt; border: .5pt solid #000; border-radius: 50%; vertical-align: middle; }
            .selected { display: block; width: 4pt; height: 4pt; margin: 1pt; background: #000; border-radius: 50%; }
            .condition { margin-left: 8pt; }
            .vitals { margin: 6pt 0; }
            .vitals td { border: .5pt solid #000; padding: 6pt 8pt; vertical-align: middle; }
            .medicines { margin: 6pt 0; -fs-table-paginate: paginate; }
            .medicines th,.medicines td { border: .5pt solid #000; padding: 5pt; vertical-align: top; text-align: left; font-size: 10.3pt; }
            .medicines .index { width: 7%; text-align: center; }
            .medicines th+th { width: 34.3%; }
            .medicines th+th+th { width: 31.5%; }
            .medicines th+th+th+th { width: 27.2%; }
            .medicines tr { page-break-inside: avoid; }
            .treatment { margin-top: 8pt; page-break-after: avoid; }
            .signature { margin-top: 12pt; page-break-inside: avoid; }
            .signature td { width: 50%; text-align: center; }
            .signature-space { height: 40pt; }
            """;
}
