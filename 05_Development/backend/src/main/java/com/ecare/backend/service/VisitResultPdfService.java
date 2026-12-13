package com.ecare.backend.service;

import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import com.ecare.backend.entity.Appointment;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.MedicalRecord;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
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
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

/**
 * UC-27 View Appointment Result as a printable "Kết quả khám bệnh" PDF, made from the completed visit on each request
 * (nothing is stored). Readers: the elderly user (own visit), a family member with an accepted link (BR-02), and a
 * doctor who treats the patient (the doctor of the visit, the responsible doctor, or a doctor who examined the
 * patient). Every export is written to the audit log (BR-21).
 */
@Service
@RequiredArgsConstructor
public class VisitResultPdfService {

    static final String EXPORT_VISIT_RESULT = "EXPORT_VISIT_RESULT";
    private static final String COMPLETED = "Completed";
    private static final String FONT_DIR = "/net/sf/jasperreports/fonts/dejavu/";
    private static final String BODY_FONT = "Body";
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final FamilyLinkRepository familyLinkRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final UserRepository userRepository;
    private final VitalReadingRepository vitalReadingRepository;
    private final PrescriptionService prescriptionService;
    private final AuditLogService auditLogService;

    /** The PDF of one completed visit, if the user may read it. */
    @Transactional(readOnly = true)
    public byte[] export(AuthenticatedUser user, Integer appointmentId, String ip) {
        Appointment appointment = appointmentRepository.findWithPeople(appointmentId)
                .orElseThrow(() -> new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND));
        if (!canRead(user, appointment)) {
            // Same answer as a missing visit: do not reveal that it exists.
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_FOUND);
        }
        if (!COMPLETED.equals(appointment.getStatus())) {
            throw new ApiException(ErrorCode.APPOINTMENT_NOT_OPEN, "The visit has no result yet");
        }
        byte[] pdf = render(html(appointment));
        auditLogService.record(user.userId(), EXPORT_VISIT_RESULT, "Appointment", appointmentId.longValue(), null, ip);
        return pdf;
    }

    private boolean canRead(AuthenticatedUser user, Appointment appointment) {
        Patient patient = appointment.getPatient();
        return switch (user.role()) {
            case ELDERLY -> user.userId().equals(patient.getUserId());
            case FAMILY_MEMBER -> familyLinkRepository.hasAcceptedFamilyLink(user.userId(), patient.getPatientId());
            case DOCTOR -> doctorRepository.findDoctorIdByUserId(user.userId())
                    .map(doctorId -> doctorId.equals(appointment.getDoctor().getDoctorId())
                            || doctorId.equals(patient.getResponsibleDoctorId())
                            || appointmentRepository.doctorHasVisitWith(doctorId, patient.getPatientId()))
                    .orElse(false);
            default -> false;
        };
    }

    /** The visit as an XHTML page (openhtmltopdf needs well-formed XML). */
    String html(Appointment a) {
        Patient patient = a.getPatient();
        Doctor doctor = a.getDoctor();
        String patientName = userRepository.findById(patient.getUserId()).map(User::getFullName).orElse("");
        MedicalRecord record = medicalRecordRepository.findByPatientPatientId(patient.getPatientId()).orElse(null);
        VitalReading vitals = vitalReadingRepository.findFirstByAppointmentIdOrderByIdDesc(a.getAppointmentId())
                .orElse(null);
        List<PrescriptionItemResponse> medicines = prescriptionService
                .itemsOfAppointments(List.of(a.getAppointmentId()))
                .getOrDefault(a.getAppointmentId(), List.of());

        StringBuilder h = new StringBuilder(4096);
        h.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?><html><head><style>").append(CSS).append("</style></head><body>");

        // Header as on a paper form: centre name on the left, codes on the right.
        h.append("<table class=\"head\"><tr><td class=\"org\">TRUNG TÂM CHĂM SÓC NGƯỜI CAO TUỔI<br/>")
                .append("<b>E-CARE</b><div class=\"rule\"></div></td>")
                .append("<td class=\"codes\">Mã bệnh nhân: <b>").append(esc(patient.getPatientCode())).append("</b><br/>")
                .append("Mã lượt khám: <b>").append(a.getAppointmentId()).append("</b></td></tr></table>");
        h.append("<h1>KẾT QUẢ KHÁM BỆNH</h1><p class=\"sub\">(Ngày khám: ")
                .append(a.getScheduledStart().format(TIME)).append(" ngày ")
                .append(a.getScheduledStart().format(DATE)).append(")</p>");

        // I. Administrative information.
        h.append("<h2>I. HÀNH CHÍNH</h2><table class=\"info\">")
                .append("<tr><td colspan=\"2\">1. Họ và tên: <b>").append(esc(patientName.toUpperCase())).append("</b></td></tr>")
                .append("<tr><td>2. Ngày sinh: ").append(date(patient.getDateOfBirth())).append(age(patient.getDateOfBirth()))
                .append("</td><td>3. Giới tính: ").append(esc(gender(patient.getGender()))).append("</td></tr>")
                .append("<tr><td colspan=\"2\">4. Địa chỉ: ").append(esc(patient.getAddress())).append("</td></tr>")
                .append("<tr><td>5. Phòng khám: ").append(esc(doctor.getRoom()))
                .append("</td><td>6. Chuyên khoa: ").append(esc(doctor.getSpecialty())).append("</td></tr></table>");

        // II. Exam result (SOAP order), numbered lines like a printed form.
        h.append("<h2>II. KẾT QUẢ KHÁM</h2>");
        int n = 1;
        n = line(h, n, "Lý do khám", notBlank(a.getReason()) ? multiline(a.getReason()) : null);
        n = line(h, n, "Tiền sử bệnh", record != null && notBlank(record.getPastDiagnoses())
                ? multiline(record.getPastDiagnoses()) : null);
        n = line(h, n, "Dị ứng thuốc", record != null && notBlank(record.getAllergies())
                ? multiline(record.getAllergies()) : null);
        n = line(h, n, "Triệu chứng, bệnh sử", notBlank(a.getSymptoms()) ? multiline(a.getSymptoms()) : null);
        n = line(h, n, "Dấu hiệu sinh tồn", vitalsText(vitals));
        n = line(h, n, "Khám lâm sàng", notBlank(a.getFindings()) ? multiline(a.getFindings()) : null);
        n = line(h, n, "Chẩn đoán", notBlank(a.getDiagnosis()) ? "<b>" + multiline(a.getDiagnosis()) + "</b>" : null);
        n = line(h, n, "Kết luận và hướng điều trị", notBlank(a.getConclusion()) ? multiline(a.getConclusion()) : null);
        n = line(h, n, "Lời dặn", notBlank(a.getAdvice()) ? multiline(a.getAdvice()) : null);
        line(h, n, "Ngày tái khám đề nghị", a.getSuggestedReexamDate() != null ? date(a.getSuggestedReexamDate()) : "Không cần tái khám");

        // III. Prescription.
        h.append("<h2>III. ĐƠN THUỐC</h2>");
        if (medicines.isEmpty()) {
            h.append("<p class=\"line\"><i>Không kê thuốc trong lần khám này.</i></p>");
        } else {
            h.append("<table class=\"grid\"><thead><tr><th class=\"n\">STT</th><th class=\"m\">Tên thuốc, hàm lượng</th>")
                    .append("<th>Cách dùng</th><th class=\"q\">Số lượng</th></tr></thead><tbody>");
            int i = 1;
            for (PrescriptionItemResponse m : medicines) {
                h.append("<tr><td class=\"n\">").append(i++).append("</td><td><b>").append(esc(m.getMedicineName()))
                        .append("</b></td><td>").append(esc(usage(m))).append("</td><td class=\"q\">")
                        .append(esc(quantity(m))).append("</td></tr>");
            }
            h.append("</tbody></table>");
        }

        // Signature block: date line, title, "(Ký, ghi rõ họ tên)", space to sign, name.
        LocalDate day = a.getScheduledStart().toLocalDate();
        h.append("<table class=\"sign\"><tr><td class=\"note\"><i>Khi tái khám, vui lòng mang theo phiếu này.</i></td>")
                .append("<td class=\"who\"><i>Ngày ").append(String.format("%02d", day.getDayOfMonth()))
                .append(" tháng ").append(String.format("%02d", day.getMonthValue())).append(" năm ").append(day.getYear())
                .append("</i><br/><b>BÁC SĨ KHÁM BỆNH</b><br/><i class=\"hint\">(Ký, ghi rõ họ tên)</i>")
                .append("<div class=\"space\"></div><b>").append(esc(doctor.getUser().getFullName()))
                .append("</b></td></tr></table>");
        h.append("</body></html>");
        return h.toString();
    }

    private static byte[] render(String html) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PdfRendererBuilder builder = new PdfRendererBuilder();
            builder.useFastMode();
            registerFonts(builder);
            builder.withHtmlContent(html, null);
            builder.toStream(out);
            builder.run();
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Could not create the visit result PDF", e);
        }
    }

    /**
     * Times New Roman, as on printed hospital forms, when the server has it (Windows, or Linux with the Microsoft core
     * fonts). The font is not shipped with the app (it is licensed by Microsoft); without it DejaVu Serif, bundled in
     * jasperreports-fonts, is used. Both have the Vietnamese glyphs and are embedded in the PDF.
     */
    private static void registerFonts(PdfRendererBuilder builder) {
        String[][] faces = {
            {"times.ttf", "Times_New_Roman.ttf", "DejaVuSerif.ttf"},
            {"timesbd.ttf", "Times_New_Roman_Bold.ttf", "DejaVuSerif-Bold.ttf"},
            {"timesi.ttf", "Times_New_Roman_Italic.ttf", "DejaVuSerif-Italic.ttf"},
            {"timesbi.ttf", "Times_New_Roman_Bold_Italic.ttf", "DejaVuSerif-BoldItalic.ttf"},
        };
        int[] weights = {400, 700, 400, 700};
        boolean[] italics = {false, false, true, true};
        for (int k = 0; k < faces.length; k++) {
            PdfRendererBuilder.FontStyle style = italics[k]
                    ? PdfRendererBuilder.FontStyle.ITALIC : PdfRendererBuilder.FontStyle.NORMAL;
            File system = systemFont(faces[k][0], faces[k][1]);
            if (system != null) {
                builder.useFont(system, BODY_FONT, weights[k], style, true);
            } else {
                String file = faces[k][2];
                builder.useFont(() -> {
                    InputStream in = VisitResultPdfService.class.getResourceAsStream(FONT_DIR + file);
                    if (in == null) {
                        throw new IllegalStateException("Font not found: " + file);
                    }
                    return in;
                }, BODY_FONT, weights[k], style, true);
            }
        }
    }

    private static File systemFont(String windowsName, String linuxName) {
        String windir = System.getenv("WINDIR");
        List<File> candidates = List.of(
                new File(windir != null ? windir : "C:\\Windows", "Fonts\\" + windowsName),
                new File("/usr/share/fonts/truetype/msttcorefonts/" + linuxName),
                new File("/usr/share/fonts/truetype/msttcorefonts/" + windowsName),
                new File("/Library/Fonts/Microsoft/" + windowsName));
        return candidates.stream().filter(File::isFile).findFirst().orElse(null);
    }

    /** One numbered line "n. Label: value"; an empty value prints "Không ghi nhận". Returns the next number. */
    private static int line(StringBuilder h, int n, String label, String html) {
        h.append("<p class=\"line\">").append(n).append(". <b>").append(esc(label)).append(":</b> ")
                .append(html != null ? html : "<i>Không ghi nhận</i>").append("</p>");
        return n + 1;
    }

    private static String vitalsText(VitalReading v) {
        if (v == null) {
            return null;
        }
        StringBuilder s = new StringBuilder();
        if (v.getSystolicBp() != null && v.getDiastolicBp() != null) {
            s.append("Huyết áp: ").append(v.getSystolicBp()).append('/').append(v.getDiastolicBp()).append("&#160;mmHg");
        }
        part(s, "Mạch", v.getHeartRate() != null ? v.getHeartRate().toString() : null, "lần/phút");
        part(s, "Nhiệt độ", number(v.getTemperature()), "°C");
        part(s, "SpO2", number(v.getSpo2()), "%");
        return s.isEmpty() ? null : s.toString();
    }

    private static void part(StringBuilder s, String label, String value, String unit) {
        if (value == null) {
            return;
        }
        if (!s.isEmpty()) {
            s.append("; ");
        }
        s.append(label).append(":&#160;").append(value).append("&#160;").append(unit);
    }

    /** "1 viên × 2 lần/ngày (08:00, 20:00) · 30 ngày · Uống sau ăn". */
    static String usage(PrescriptionItemResponse m) {
        StringBuilder s = new StringBuilder();
        s.append(nz(m.getDosage())).append(' ').append(nz(m.getUnit()).toLowerCase())
                .append(" × ").append(m.getFrequencyPerDay()).append(" lần/ngày");
        if (notBlank(m.getScheduleTimes())) {
            s.append(" (").append(m.getScheduleTimes()).append(')');
        }
        s.append(" · ").append(m.getDurationDays()).append(" ngày");
        if (notBlank(m.getInstructions())) {
            s.append(" · ").append(m.getInstructions());
        }
        return s.toString();
    }

    /** Total amount for the course: dose × times a day × days, when the dose is a number ("1", "0.5"). */
    static String quantity(PrescriptionItemResponse m) {
        int times = m.getFrequencyPerDay() == null ? 0 : m.getFrequencyPerDay();
        int days = m.getDurationDays() == null ? 0 : m.getDurationDays();
        try {
            BigDecimal dose = new BigDecimal(nz(m.getDosage()).trim().replace(',', '.'));
            BigDecimal total = dose.multiply(BigDecimal.valueOf((long) times * days)).stripTrailingZeros();
            return total.toPlainString() + " " + nz(m.getUnit());
        } catch (NumberFormatException e) {
            return (times * days) + " lần dùng";
        }
    }

    private static String gender(String g) {
        if (g == null) {
            return "";
        }
        return switch (g) {
            case "Male" -> "Nam";
            case "Female" -> "Nữ";
            default -> g;
        };
    }

    private static String age(LocalDate dob) {
        return dob == null ? "" : " (" + Period.between(dob, LocalDate.now()).getYears() + " tuổi)";
    }

    private static String date(LocalDate d) {
        return d == null ? "" : d.format(DATE);
    }

    private static String number(BigDecimal n) {
        return n == null ? null : n.stripTrailingZeros().toPlainString().replace('.', ',');
    }

    private static String multiline(String text) {
        return esc(text).replace("\r\n", "\n").replace("\n", "<br/>");
    }

    private static String esc(String text) {
        return text == null ? "" : HtmlUtils.htmlEscape(text, "UTF-8").replace("&nbsp;", "&#160;");
    }

    private static String nz(String text) {
        return text == null ? "" : text;
    }

    private static boolean notBlank(String text) {
        return text != null && !text.isBlank();
    }

    /** Black on white, Times 12pt: printed like a Word form. */
    private static final String CSS = """
            @page { size: A4; margin: 15mm 18mm 15mm 22mm; }
            body { font-family: 'Body'; font-size: 12pt; color: #000; line-height: 1.35; }
            table { border-collapse: collapse; width: 100%; }
            .head td { vertical-align: top; font-size: 11pt; }
            .head .org { width: 58%; text-align: center; }
            .head .org b { font-size: 13pt; }
            .head .rule { width: 34%; margin: 2px auto 0 auto; border-top: 0.8pt solid #000; }
            .head .codes { text-align: right; }
            h1 { text-align: center; font-size: 16pt; font-weight: 700; margin: 16px 0 0 0; }
            .sub { text-align: center; font-style: italic; margin: 2px 0 8px 0; }
            h2 { font-size: 12pt; font-weight: 700; margin: 10px 0 3px 0; }
            .info td { padding: 1px 0; width: 50%; vertical-align: top; }
            .line { margin: 2px 0; text-align: justify; }
            .grid { margin-top: 4px; }
            .grid th, .grid td { border: 0.6pt solid #000; padding: 4px 5px; vertical-align: top; font-size: 11.5pt; }
            .grid th { font-weight: 700; text-align: center; }
            .grid .n { width: 7%; text-align: center; }
            .grid .m { width: 30%; }
            .grid .q { width: 16%; text-align: center; }
            .sign { margin-top: 12px; page-break-inside: avoid; }
            .sign td { width: 50%; vertical-align: top; }
            .sign .note { font-size: 11pt; padding-top: 4px; }
            .sign .who { text-align: center; }
            .sign .hint { font-size: 11pt; }
            .sign .space { height: 58px; }
            """;
}
