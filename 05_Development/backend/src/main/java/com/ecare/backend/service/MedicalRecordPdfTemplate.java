package com.ecare.backend.service;

import com.ecare.backend.dto.medicalrecord.*;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.entity.User;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;
import org.springframework.web.util.HtmlUtils;

/** Pure presentation of the supplied MS: 15/BV-01 form and separately attributed saved information. */
final class MedicalRecordPdfTemplate {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter ARRIVAL = DateTimeFormatter.ofPattern("HH 'giờ' mm 'phút, ngày' d 'tháng' M 'năm' yyyy");

    private MedicalRecordPdfTemplate() {}

    static String render(Patient patient, User user, MedicalRecordResponse record,
                         List<PrescriptionItem> medicines, Clock clinicClock) {
        var visit = record.latestCompletedVisit();
        var h = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?><html xmlns=\"http://www.w3.org/1999/xhtml\"><head><style>");
        h.append(CSS).append("</style></head><body>");
        header(h, visit);
        administration(h, patient, user, visit, record.primaryFamilyContact(), clinicClock);
        h.append("<h2>II. LÝ DO VÀO VIỆN</h2>").append(note(null, visit == null ? null : visit.reason()));
        h.append("<h2>III. HỎI BỆNH</h2>")
                .append(note("1. Quá trình bệnh lý", visit == null ? null : visit.symptoms()))
                .append("<p class=\"label\"><b>2. Tiền sử bệnh:</b></p>")
                .append("<div class=\"personal-history\"><p class=\"label\"><b>+ Bản thân:</b></p>")
                .append(field("Dị ứng", record.allergies()))
                .append(field("Chẩn đoán trước đây", record.pastDiagnoses()))
                .append("</div>").append(note("+ Gia đình", null));
        // Preserve unclassified background without guessing personal or family history.
        if (present(patient.getHealthBackground())) {
            h.append(note("Tiền sử bệnh đã ghi nhận", patient.getHealthBackground()));
        }
        examination(h, record);
        supplementary(h, record, medicines);
        summary(h);
        return h.append("</body></html>").toString();
    }

    private static void header(StringBuilder h, LatestCompletedVisitResponse visit) {
        h.append("""
                <table class="header"><tr><td class="facility">
                <p>TT Y tế:
                """).append(value("Chăm Sóc Sức Khỏe Người Cao Tuổi")).append("""
                </p><p>Bệnh viện: <span class="blank"></span></p>
                </td><td class="title"><h1>BỆNH ÁN NGOẠI TRÚ</h1><p>KHOA:
                """).append(value(visit == null ? null : visit.specialty())).append("""
                </p></td>
                <td class="reference"><p>MS: 15/BV-01</p><p>Số ngoại trú: <span class="short-blank"></span></p>
                <p>Số lưu trữ: <span class="short-blank"></span></p></td></tr></table>
                """);
    }

    private static void administration(StringBuilder h, Patient patient, User user,
                                       LatestCompletedVisitResponse visit, PrimaryFamilyContactResponse contact, Clock clinicClock) {
        LocalDate birth = patient.getDateOfBirth();
        String age = birth == null ? "" : Integer.toString(Period.between(birth,
                LocalDate.now(clinicClock.withZone(AppointmentService.CLINIC_ZONE))).getYears());
        h.append("<h2>I. HÀNH CHÍNH</h2><table class=\"admin\"><tr><td>")
                .append("1. Họ và tên (In hoa): <b>").append(value(user.getFullName() == null ? null : user.getFullName().toUpperCase(Locale.forLanguageTag("vi-VN"))))
                .append("</b></td><td class=\"birth\">2. Sinh ngày: ")
                .append(boxes(birth == null ? "" : birth.format(DateTimeFormatter.ofPattern("dd")), 2)).append(" / ")
                .append(boxes(birth == null ? "" : birth.format(DateTimeFormatter.ofPattern("MM")), 2)).append(" / ")
                .append(boxes(birth == null ? "" : birth.format(DateTimeFormatter.ofPattern("yyyy")), 4))
                .append("&#160; Tuổi ").append(boxes(age, Math.max(2, age.length())))
                .append("</td></tr><tr><td>3. Giới: ")
                .append(choice("1. Nam", "Male".equals(patient.getGender())))
                .append("&#160; ").append(choice("2. Nữ", "Female".equals(patient.getGender())))
                .append("</td><td>4. Nghề nghiệp: <span class=\"blank\"></span> ").append(boxes("", 2))
                .append("</td></tr><tr><td>5. Dân tộc: <span class=\"blank\"></span> ").append(boxes("", 2))
                .append("</td><td>6. Ngoại kiều: <span class=\"blank\"></span> ").append(boxes("", 2))
                .append("</td></tr></table>");
        h.append("""
                <p>7. Địa chỉ:</p>
                <table class="address"><tr><td>Số nhà: <span class="short-blank"></span></td>
                <td>Thôn, phố: <span class="blank"></span></td><td>Xã, phường: <span class="blank"></span></td></tr></table>
                <table class="admin"><tr><td>Huyện (Q, Tx): <span class="blank"></span></td>
                <td>Tỉnh, thành phố: <span class="blank"></span></td></tr></table>
                """);
        h.append("<p class=\"codes\">Mã huyện ").append(boxes("", 2)).append("&#160; Mã tỉnh ").append(boxes("", 2)).append("</p>")
                .append(field("Địa chỉ đã ghi nhận", patient.getAddress()));
        h.append("<table class=\"admin\"><tr><td>8. Nơi làm việc: <span class=\"blank\"></span></td>")
                .append("<td>9. Đối tượng: ").append(choice("1. BHYT", false)).append("&#160; ").append(choice("2. Thu phí", false))
                .append("<br/>&#160;&#160;&#160;&#160;&#160;&#160;&#160;&#160;&#160;&#160;&#160;&#160;&#160; ")
                .append(choice("3. Miễn", false)).append("&#160; ").append(choice("4. Khác", false)).append("</td></tr></table>")
                .append("<p class=\"insurance\">10. BHYT giá trị đến ngày <span class=\"date-blank\"></span> tháng <span class=\"date-blank\"></span> năm <span class=\"short-blank\"></span>")
                .append("&#160; Số thẻ BHYT ").append(boxes("", 15)).append("</p>");
        String contactName = contact == null ? null : String.join(", ", Stream.of(contact.fullName(), contact.address())
                .filter(part -> part != null && !part.isBlank()).toList());
        h.append("<table class=\"admin\"><tr><td>")
                .append(field("11. Họ tên, địa chỉ người nhà khi cần báo tin", contactName))
                .append("</td><td>").append(field("Điện thoại số", contact == null ? null : contact.phone()))
                .append("</td></tr></table>")
                .append(field("12. Đến khám bệnh lúc", visit == null || visit.checkInTime() == null ? null : visit.checkInTime().format(ARRIVAL)))
                .append("<table class=\"admin phone\"><tr><td>").append(field("13. Số điện thoại người bệnh", user.getPhone()))
                .append("</td><td>").append(field("CCCD", user.getCccd())).append("</td></tr></table>");
        // The only approved presentation defaults; they are not persisted patient facts.
        h.append("<table class=\"referral\"><tr><td>14. Chẩn đoán của nơi giới thiệu: ")
                .append(value("Không có")).append("</td><td>")
                .append(choice("1. Y tế", false)).append("&#160; ").append(choice("2. Tự đến", true)).append("</td></tr></table>");
    }

    private static void examination(StringBuilder h, MedicalRecordResponse record) {
        var visit = record.latestCompletedVisit();
        var vitals = visit == null ? null : visit.vitals();
        h.append("<h2 class=\"new-page\">IV. KHÁM BỆNH</h2><table class=\"exam-top\"><tr><td class=\"exam-notes\">")
                .append(note("1. Toàn thân", null)).append(note("2. Các bộ phận", null))
                .append("</td><td><table class=\"vitals\">")
                .append(metric("Mạch", vitals == null || vitals.heartRate() == null ? null : vitals.heartRate().toString(), "lần/phút"))
                .append(metric("SpO₂", vitals == null ? null : number(vitals.spo2()), "%"))
                .append(metric("Nhiệt độ", vitals == null ? null : number(vitals.temperature()), "°C"));
        String pressure = vitals == null || (vitals.systolicBp() == null && vitals.diastolicBp() == null) ? null
                : (vitals.systolicBp() == null ? "" : vitals.systolicBp()) + " / " + (vitals.diastolicBp() == null ? "" : vitals.diastolicBp());
        h.append(metric("Huyết áp", pressure, "mmHg")).append(metric("Nhịp thở", null, "lần/phút"))
                .append(metric("Cân nặng", number(record.weightKg()), "kg")).append("</table></td></tr></table>");
        h.append(note("Khám lâm sàng đã ghi nhận", visit == null ? null : visit.findings()))
                .append(note("3. Tóm tắt kết quả cận lâm sàng", null))
                .append(note("4. Chẩn đoán ban đầu", visit == null ? null : visit.diagnosis()))
                .append(note("5. Đã xử lý (thuốc, chăm sóc)", null))
                .append("<table class=\"discharge\"><tr><td>").append(note("6. Chẩn đoán khi ra viện", null))
                .append("</td><td class=\"diagnosis-code\">Mã ").append(boxes("", 4)).append("</td></tr></table>")
                .append("<p>7. Điều trị ngoại trú từ ngày <span class=\"blank\"></span> đến ngày <span class=\"blank\"></span></p>");
        h.append("<div class=\"signatures\"><p class=\"signature-date\">Ngày ........ tháng ........ năm ........</p>")
                .append("<table><tr><td><b>Giám đốc bệnh viện</b><br/><i>(Ký, ghi rõ họ tên)</i><div class=\"signature-space\"></div>")
                .append(field("Họ và tên", null)).append("</td><td><b>Bác sỹ khám bệnh</b><br/><i>(Ký, ghi rõ họ tên)</i><div class=\"signature-space\"></div>")
                .append(field("Họ và tên", visit == null ? null : visit.doctorName())).append("</td></tr></table></div>");
    }

    private static void summary(StringBuilder h) {
        h.append("<h2 class=\"new-page\">TỔNG KẾT BỆNH ÁN</h2><div class=\"summary\">")
                .append(note("1. Quá trình bệnh lý và diễn biến lâm sàng", null))
                .append(note("2. Tóm tắt kết quả xét nghiệm cận lâm sàng có giá trị chẩn đoán", null))
                .append("<p class=\"label\"><b>3. Chẩn đoán ra viện:</b></p>")
                .append("<table class=\"discharge\"><tr><td>").append(note("- Bệnh chính", null))
                .append("</td><td class=\"diagnosis-code\">").append(boxes("", 4)).append("</td></tr><tr><td>")
                .append(note("- Bệnh kèm theo (nếu có)", null))
                .append("</td><td class=\"diagnosis-code\">").append(boxes("", 4)).append("</td></tr></table>")
                .append(note("4. Phương pháp điều trị", null)).append(note("5. Tình trạng người bệnh ra viện", null))
                .append(note("6. Hướng điều trị và các chế độ tiếp theo", null)).append("</div>");
        h.append("""
                <table class="handover"><tr><td class="inventory-cell"><p class="center"><b>Hồ sơ, phim, ảnh</b></p>
                <table class="inventory"><thead><tr><th>Loại</th><th class="count">Số tờ</th></tr></thead><tbody>
                <tr><td>X-quang</td><td></td></tr><tr><td>CT Scanner</td><td></td></tr>
                <tr><td>Siêu âm</td><td></td></tr><tr><td>Xét nghiệm</td><td></td></tr>
                <tr><td>Khác ........................</td><td></td></tr><tr><td>Toàn bộ hồ sơ</td><td></td></tr>
                </tbody></table></td><td class="handover-signatures">
                <p><b>Người giao hồ sơ</b></p><div class="handover-space"></div><p>Họ tên: <span class="blank"></span></p>
                <p><b>Người nhận hồ sơ</b></p><div class="handover-space"></div><p>Họ tên: <span class="blank"></span></p>
                </td></tr></table>
                <div class="signatures"><p class="signature-date">Ngày ........ tháng ........ năm ........</p>
                <table><tr><td></td><td><b>Bác sỹ điều trị</b><br/><i>(Ký, ghi rõ họ tên)</i>
                <div class="signature-space"></div><p>Họ tên: <span class="blank"></span></p></td></tr></table></div>
                """);
    }

    private static void supplementary(StringBuilder h, MedicalRecordResponse record, List<PrescriptionItem> medicines) {
        var visit = record.latestCompletedVisit();
        var conditions = record.chronicConditions();
        h.append("<h2 class=\"supplement-title\">THÔNG TIN BỔ SUNG</h2>");
        if (visit != null) {
            if (present(visit.specialty())) h.append(field("Chuyên khoa của lần khám", visit.specialty()));
            h.append(field("Kết luận đã ghi nhận", visit.conclusion())).append(field("Lời dặn đã ghi nhận", visit.advice()));
            h.append(field("Ngày tái khám đề nghị", visit.suggestedReexamDate() == null ? null : visit.suggestedReexamDate().format(DATE)));
        }
        if (present(record.bloodType())) h.append(field("Nhóm máu đã lưu", record.bloodType()));
        if (record.heightCm() != null) h.append(field("Chiều cao đã lưu", number(record.heightCm()) + " cm"));
        h.append("<h3>Bệnh mạn tính</h3>");
        if (conditions != null) {
            for (var condition : conditions) {
                h.append("<div class=\"condition\"><p><b>").append(text(condition.conditionName())).append("</b></p><p>");
                if (condition.diagnosedDate() != null) h.append("Ngày chẩn đoán: ").append(condition.diagnosedDate().format(DATE)).append(". ");
                if (present(condition.severity())) h.append("Mức độ: ").append(text(severityLabel(condition.severity()))).append(". ");
                if (present(condition.status())) h.append(text(statusLabel(condition.status())));
                h.append("</p>");
                if (present(condition.notes())) h.append("<p>").append(text(condition.notes())).append("</p>");
                h.append("</div>");
            }
        }
        if (medicines != null && !medicines.isEmpty()) medicines(h, medicines);
    }

    private static void medicines(StringBuilder h, List<PrescriptionItem> medicines) {
        h.append("<h3>Thuốc đã kê trong lần khám</h3><table class=\"medicines\"><thead><tr><th class=\"index\">STT</th>")
                .append("<th>Tên thuốc, hàm lượng</th><th>Liều và cách dùng</th><th>Thời gian dùng</th></tr></thead><tbody>");
        int index = 1;
        for (var medicine : medicines) {
            LocalDate start = medicine.getPrescription().getStartDate();
            h.append("<tr><td class=\"index\">").append(index++).append("</td><td><b>").append(text(medicine.getMedicineName())).append("</b></td><td>")
                    .append(text(medicine.getDosage())).append(' ').append(text(medicine.getUnit())).append("/lần, ").append(text(medicine.getScheduleTimes()));
            if (present(medicine.getInstructions())) h.append("<br/>").append(text(medicine.getInstructions()));
            h.append("</td><td>");
            if (start != null) {
                h.append(start.format(DATE));
                if (medicine.getDurationDays() != null) h.append(" - ").append(start.plusDays(medicine.getDurationDays() - 1L).format(DATE));
            }
            if (medicine.getDurationDays() != null) h.append("<br/>").append(medicine.getDurationDays()).append(" ngày");
            h.append("</td></tr>");
        }
        h.append("</tbody></table>");
    }

    private static String metric(String label, String value, String unit) {
        return "<tr><td>" + label + ":</td><td class=\"metric-value\"><b>" + value(value) + "</b></td><td>" + unit + "</td></tr>";
    }

    private static String field(String label, String value) {
        return "<p>" + label + ": " + value(value) + "</p>";
    }

    private static String note(String label, String value) {
        return "<div class=\"note\">" + (label == null ? "" : "<p class=\"label\"><b>" + label + ":</b></p>")
                + (present(value) ? "<p class=\"written-answer\">" + text(value) + "</p>" : "<div class=\"writing-line\"></div><div class=\"writing-line\"></div>") + "</div>";
    }

    private static String value(String value) {
        return present(value) ? "<span class=\"answer\">" + text(value) + "</span>" : "<span class=\"blank\"></span>";
    }

    private static String boxes(String digits, int count) {
        var h = new StringBuilder("<span class=\"boxes\">");
        for (int i = 0; i < count; i++) h.append("<span class=\"box\">").append(i < digits.length() ? text(digits.substring(i, i + 1)) : "&#160;").append("</span>");
        return h.append("</span>").toString();
    }

    private static String choice(String label, boolean checked) {
        return "<span class=\"choice\"><span class=\"tick\">" + (checked ? "×" : "&#160;") + "</span> " + label + "</span>";
    }

    private static String severityLabel(String value) {
        return switch (value.trim().toLowerCase(Locale.ROOT)) {
            case "mild" -> "Nhẹ";
            case "moderate" -> "Vừa";
            case "severe" -> "Nặng";
            default -> value;
        };
    }

    private static String statusLabel(String value) {
        return switch (value) {
            case "Active" -> "Đang theo dõi";
            case "Resolved" -> "Đã ổn định";
            default -> value;
        };
    }

    private static boolean present(String value) { return value != null && !value.isBlank(); }
    private static String number(BigDecimal value) { return value == null ? null : value.stripTrailingZeros().toPlainString().replace('.', ','); }
    private static String text(String value) {
        return value == null ? "" : HtmlUtils.htmlEscape(value, "UTF-8").replace("&nbsp;", "&#160;").replace("\r\n", "\n").replace("\n", "<br/>");
    }

    private static final String CSS = """
            @page { size: A4; margin: 32pt 37pt; @bottom-center { content: 'Trang ' counter(page) '/' counter(pages); font-family: 'Body'; font-size: 9pt; } }
            body { margin: 0; font-family: 'Body'; font-size: 10.8pt; line-height: 14pt; color: #000; }
            p { margin: 0 0 5pt; }
            h1 { font-size: 16pt; line-height: 21pt; margin: 0 0 8pt; white-space: nowrap; }
            h2 { font-size: 11pt; margin: 10pt 0 8pt; page-break-after: avoid; }
            h3 { font-size: 10.8pt; margin: 9pt 0 5pt; page-break-after: avoid; }
            table { width: 100%; border-collapse: collapse; }
            td { vertical-align: top; }
            .header { margin-bottom: 16pt; }
            .facility { width: 27%; font-size: 9.5pt; }
            .title { width: 49%; text-align: center; }
            .reference { width: 24%; font-size: 9.5pt; padding-left: 8pt; }
            .header .blank { min-width: 55pt; }
            .header .short-blank { min-width: 40pt; }
            .admin td { width: 50%; padding: 0 10pt 7pt 0; }
            .admin td+td { padding-right: 0; }
            .admin .birth { white-space: nowrap; font-size: 10pt; }
            .admin p { margin-bottom: 0; }
            .blank,.short-blank,.date-blank { display: inline-block; min-width: 90pt; height: 10pt; border-bottom: .5pt dotted #666; }
            .answer { border-bottom: .5pt dotted #666; }
            .short-blank { min-width: 35pt; }
            .date-blank { min-width: 15pt; }
            .boxes { white-space: nowrap; }
            .box { display: inline-block; width: 9pt; height: 12pt; border: .5pt solid #000; text-align: center; font-size: 9pt; line-height: 12pt; vertical-align: baseline; }
            .choice { white-space: nowrap; }
            .tick { display: inline-block; width: 8pt; height: 8pt; border: .5pt solid #000; text-align: center; font-size: 9pt; line-height: 8pt; }
            .address td { width: 33.33%; padding-bottom: 5pt; }
            .address .blank { min-width: 60pt; }
            .codes { font-size: 9pt; margin-bottom: 5pt; }
            .insurance { font-size: 10pt; white-space: nowrap; margin: 2pt 0 7pt; }
            .insurance .box { width: 8pt; }
            .phone { border-top: .5pt solid #888; margin-top: 6pt; }
            .phone td { padding-top: 6pt; }
            .referral { margin: 0 0 8pt; }
            .referral td { white-space: nowrap; }
            .referral td+td { text-align: right; }
            .label { margin: 0 0 3pt; page-break-after: avoid; }
            .note { margin-bottom: 8pt; }
            .writing-line { height: 13pt; border-bottom: .5pt dotted #777; }
            .written-answer { min-height: 13pt; border-bottom: .5pt dotted #777; }
            .personal-history { margin: 6pt 0 8pt 8pt; }
            .new-page { page-break-before: always; margin-top: 0; }
            .exam-top { margin-bottom: 8pt; page-break-inside: avoid; }
            .exam-notes { width: 67%; padding-right: 12pt; }
            .vitals { border: .6pt solid #000; font-size: 9.3pt; }
            .vitals td { padding: 3pt 3pt; white-space: nowrap; }
            .vitals .metric-value { width: 30%; text-align: center; border-bottom: .5pt dotted #777; }
            .vitals .blank { min-width: 22pt; border: none; }
            .vitals .answer { border: none; }
            .discharge { page-break-inside: avoid; }
            .discharge td:first-child { width: 80%; padding-right: 8pt; }
            .diagnosis-code { vertical-align: middle; white-space: nowrap; }
            .signatures { margin-top: 12pt; page-break-inside: avoid; }
            .signature-date { font-style: italic; text-align: right; margin-bottom: 6pt; }
            .signatures td { width: 50%; text-align: center; }
            .signature-space { height: 34pt; }
            .signatures i { font-size: 9.5pt; }
            .summary .note { margin-bottom: 6pt; }
            .summary .writing-line { height: 10pt; }
            .handover { margin-top: 12pt; page-break-inside: avoid; }
            .inventory-cell { width: 50%; padding-right: 12pt; }
            .center { text-align: center; }
            .inventory th,.inventory td { border: .5pt solid #000; padding: 4pt 6pt; text-align: left; }
            .inventory .count { width: 40pt; }
            .handover-signatures { width: 50%; padding-left: 12pt; }
            .handover-space { height: 18pt; }
            .handover-signatures p { margin-bottom: 8pt; }
            .supplement-title { border-top: .5pt solid #888; padding-top: 9pt; margin-top: 15pt; }
            .condition { margin: 0 0 9pt; }
            .condition p { margin-bottom: 3pt; }
            .medicines { margin: 6pt 0; -fs-table-paginate: paginate; }
            .medicines th,.medicines td { border: .5pt solid #000; padding: 5pt; vertical-align: top; text-align: left; font-size: 10.3pt; }
            .medicines .index { width: 7%; text-align: center; }
            .medicines th+th { width: 34%; }
            .medicines th+th+th { width: 32%; }
            .medicines th+th+th+th { width: 27%; }
            .medicines tr { page-break-inside: avoid; }
            """;
}
