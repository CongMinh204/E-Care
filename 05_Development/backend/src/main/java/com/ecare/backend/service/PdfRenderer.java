package com.ecare.backend.service;

import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;

/** Fixed XHTML renderer shared by the two clinical PDF formats. */
final class PdfRenderer {
    private static final String FONT_DIR = "/net/sf/jasperreports/fonts/dejavu/";
    private static final String BODY_FONT = "Body";

    private PdfRenderer() {}

    static byte[] render(String html) {
        return render(html, false);
    }

    static byte[] renderMedicalRecord(String html) {
        return render(html, true);
    }

    private static byte[] render(String html, boolean medicalRecord) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PdfRendererBuilder builder = new PdfRendererBuilder();
            builder.useFastMode();
            if (medicalRecord) registerMedicalRecordFonts(builder);
            else registerFonts(builder);
            builder.withHtmlContent(html, null);
            builder.toStream(out);
            builder.run();
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Could not create PDF", e);
        }
    }

    /** Embed the exact mockup typefaces on every server, independent of installed fonts. */
    private static void registerMedicalRecordFonts(PdfRendererBuilder builder) {
        String[] faces = {"Regular", "Bold", "Italic", "BoldItalic"};
        int[] weights = {400, 700, 400, 700};
        for (int i = 0; i < faces.length; i++) {
            String path = "/fonts/liberation-serif/LiberationSerif-" + faces[i] + ".ttf";
            var style = i < 2 ? PdfRendererBuilder.FontStyle.NORMAL : PdfRendererBuilder.FontStyle.ITALIC;
            builder.useFont(() -> {
                InputStream in = PdfRenderer.class.getResourceAsStream(path);
                if (in == null) throw new IllegalStateException("Font not found: " + path);
                return in;
            }, BODY_FONT, weights[i], style, true);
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
                    InputStream in = PdfRenderer.class.getResourceAsStream(FONT_DIR + file);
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

}
