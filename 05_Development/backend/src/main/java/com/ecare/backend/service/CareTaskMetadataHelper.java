package com.ecare.backend.service;

import com.ecare.backend.entity.CaregiverTaskType;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Encodes/decodes hourly rate, multi-service booking, two-way check-in/out timestamps,
 * and late-arrival alert/notification timestamps into existing columns without altering
 * the shared SQL Server schema.
 */
public final class CareTaskMetadataHelper {

    public static final long DEFAULT_HOURLY_RATE = 100_000L;

    private static final Pattern CATALOG_RATE_PATTERN =
            Pattern.compile("^\\[RATE:(\\d+)](?:\\r?\\n)?(.*)", Pattern.DOTALL);

    private static final Pattern TASK_META_PATTERN =
            Pattern.compile("^\\[\\[([^\\]]+)]](?:\\r?\\n)?(.*)", Pattern.DOTALL);

    private CareTaskMetadataHelper() {
    }

    public record ParsedCatalog(long hourlyRate, String cleanDescription) {
    }

    public record ParsedTaskMeta(
            List<Integer> serviceIds,
            long hourlyRateTotal,
            long estimatedCost,
            LocalDateTime checkInRequestedAt,
            LocalDateTime checkOutRequestedAt,
            LocalDateTime lateAlertedAt,
            LocalDateTime lateNotifiedAt,
            String feedbackType,
            String feedbackMessage,
            LocalDateTime feedbackSubmittedAt,
            String cleanNote) {
    }

    public static String encodeCatalogDescription(Long hourlyRate, String cleanDescription) {
        long rate = (hourlyRate != null && hourlyRate > 0) ? hourlyRate : DEFAULT_HOURLY_RATE;
        String note = trimToNull(stripCatalogPrefix(cleanDescription));
        if (note == null) {
            return "[RATE:" + rate + "]";
        }
        return "[RATE:" + rate + "]\n" + note;
    }

    public static ParsedCatalog parseCatalogDescription(String rawDescription) {
        if (rawDescription == null) {
            return new ParsedCatalog(DEFAULT_HOURLY_RATE, null);
        }
        Matcher m = CATALOG_RATE_PATTERN.matcher(rawDescription);
        if (m.matches()) {
            long rate = parsePositiveLong(m.group(1), DEFAULT_HOURLY_RATE);
            return new ParsedCatalog(rate, trimToNull(m.group(2)));
        }
        return new ParsedCatalog(DEFAULT_HOURLY_RATE, trimToNull(rawDescription));
    }

    public static String encodeTaskRequestNote(
            List<Integer> serviceIds, long hourlyRateTotal, long estimatedCost, String cleanNote) {
        return encodeTaskRequestNote(
                serviceIds, hourlyRateTotal, estimatedCost, null, null, null, null, cleanNote);
    }

    public static String encodeTaskRequestNote(
            List<Integer> serviceIds,
            long hourlyRateTotal,
            long estimatedCost,
            LocalDateTime checkInRequestedAt,
            LocalDateTime checkOutRequestedAt,
            String cleanNote) {
        return encodeTaskRequestNote(
                serviceIds, hourlyRateTotal, estimatedCost, checkInRequestedAt, checkOutRequestedAt, null, null, cleanNote);
    }

    public static String encodeTaskRequestNote(
            List<Integer> serviceIds,
            long hourlyRateTotal,
            long estimatedCost,
            LocalDateTime checkInRequestedAt,
            LocalDateTime checkOutRequestedAt,
            LocalDateTime lateAlertedAt,
            LocalDateTime lateNotifiedAt,
            String cleanNote) {
        return encodeTaskRequestNote(
                serviceIds,
                hourlyRateTotal,
                estimatedCost,
                checkInRequestedAt,
                checkOutRequestedAt,
                lateAlertedAt,
                lateNotifiedAt,
                null,
                null,
                null,
                cleanNote);
    }

    public static String encodeTaskRequestNote(
            List<Integer> serviceIds,
            long hourlyRateTotal,
            long estimatedCost,
            LocalDateTime checkInRequestedAt,
            LocalDateTime checkOutRequestedAt,
            LocalDateTime lateAlertedAt,
            LocalDateTime lateNotifiedAt,
            String feedbackType,
            String feedbackMessage,
            LocalDateTime feedbackSubmittedAt,
            String cleanNote) {
        String idsPart = serviceIds.stream().map(String::valueOf).reduce((a, b) -> a + "," + b).orElse("");
        StringBuilder sb = new StringBuilder();
        sb.append("[[ITEMS:").append(idsPart)
                .append("|RATE:").append(Math.max(0L, hourlyRateTotal))
                .append("|COST:").append(Math.max(0L, estimatedCost));
        if (checkInRequestedAt != null) {
            sb.append("|CIREQ:").append(checkInRequestedAt.withNano(0));
        }
        if (checkOutRequestedAt != null) {
            sb.append("|COREQ:").append(checkOutRequestedAt.withNano(0));
        }
        if (lateAlertedAt != null) {
            sb.append("|LATEALERT:").append(lateAlertedAt.withNano(0));
        }
        if (lateNotifiedAt != null) {
            sb.append("|LATENOTIFY:").append(lateNotifiedAt.withNano(0));
        }
        String fbType = trimToNull(feedbackType);
        if (fbType != null) {
            sb.append("|FBTYPE:").append(fbType.replace("|", "").replace("]", ""));
        }
        String fbMsg = trimToNull(feedbackMessage);
        if (fbMsg != null) {
            String b64 = Base64.getUrlEncoder().withoutPadding().encodeToString(fbMsg.getBytes(StandardCharsets.UTF_8));
            sb.append("|FBMSG:").append(b64);
        }
        if (feedbackSubmittedAt != null) {
            sb.append("|FBAT:").append(feedbackSubmittedAt.withNano(0));
        }
        sb.append("]]");
        String note = trimToNull(stripTaskMetaPrefix(cleanNote));
        return note == null ? sb.toString() : sb.append('\n').append(note).toString();
    }

    public static ParsedTaskMeta parseTaskRequestNote(
            String rawNote, CaregiverTaskType primaryType, LocalDateTime start, LocalDateTime end) {
        if (rawNote != null) {
            Matcher m = TASK_META_PATTERN.matcher(rawNote);
            if (m.matches() && m.group(1).contains("ITEMS:")) {
                String header = m.group(1);
                String remainder = m.group(2);
                List<Integer> ids = List.of();
                long rate = DEFAULT_HOURLY_RATE;
                Long cost = null;
                LocalDateTime ciReq = null;
                LocalDateTime coReq = null;
                LocalDateTime lateAlert = null;
                LocalDateTime lateNotify = null;
                String fbType = null;
                String fbMsg = null;
                LocalDateTime fbAt = null;
                for (String token : header.split("\\|")) {
                    int sep = token.indexOf(':');
                    if (sep <= 0) {
                        continue;
                    }
                    String key = token.substring(0, sep).trim();
                    String val = token.substring(sep + 1).trim();
                    switch (key) {
                        case "ITEMS" -> ids = parseIdList(val);
                        case "RATE" -> rate = parsePositiveLong(val, DEFAULT_HOURLY_RATE);
                        case "COST" -> cost = parseNonNegativeLong(val, -1L);
                        case "CIREQ" -> ciReq = parseDateTime(val);
                        case "COREQ" -> coReq = parseDateTime(val);
                        case "LATEALERT" -> lateAlert = parseDateTime(val);
                        case "LATENOTIFY" -> lateNotify = parseDateTime(val);
                        case "FBTYPE" -> fbType = trimToNull(val);
                        case "FBMSG" -> fbMsg = decodeBase64(val);
                        case "FBAT" -> fbAt = parseDateTime(val);
                        default -> {
                            // ignore unknown metadata keys
                        }
                    }
                }
                if (ids.isEmpty() && primaryType != null) {
                    ids = List.of(primaryType.getId());
                }
                long finalCost = (cost != null && cost >= 0) ? cost : computeCost(rate, start, end);
                return new ParsedTaskMeta(
                        ids, rate, finalCost, ciReq, coReq, lateAlert, lateNotify,
                        fbType, fbMsg, fbAt, trimToNull(remainder));
            }
        }
        List<Integer> fallbackIds = primaryType != null ? List.of(primaryType.getId()) : List.of();
        long fallbackRate = primaryType != null
                ? parseCatalogDescription(primaryType.getDescription()).hourlyRate()
                : DEFAULT_HOURLY_RATE;
        long fallbackCost = computeCost(fallbackRate, start, end);
        return new ParsedTaskMeta(
                fallbackIds, fallbackRate, fallbackCost, null, null, null, null, null, null, null, trimToNull(rawNote));
    }

    public static double computeDurationHours(LocalDateTime start, LocalDateTime end) {
        if (start == null || end == null || !end.isAfter(start)) {
            return 0.0;
        }
        long minutes = Duration.between(start, end).toMinutes();
        return Math.round((minutes / 60.0) * 100.0) / 100.0;
    }

    public static long computeCost(long hourlyRateTotal, LocalDateTime start, LocalDateTime end) {
        if (start == null || end == null || !end.isAfter(start)) {
            return 0L;
        }
        long minutes = Duration.between(start, end).toMinutes();
        return Math.round(hourlyRateTotal * (minutes / 60.0));
    }

    private static String stripCatalogPrefix(String raw) {
        if (raw == null) {
            return null;
        }
        Matcher m = CATALOG_RATE_PATTERN.matcher(raw);
        return m.matches() ? m.group(2) : raw;
    }

    private static String stripTaskMetaPrefix(String raw) {
        if (raw == null) {
            return null;
        }
        Matcher m = TASK_META_PATTERN.matcher(raw);
        return (m.matches() && m.group(1).contains("ITEMS:")) ? m.group(2) : raw;
    }

    private static List<Integer> parseIdList(String csv) {
        Set<Integer> result = new LinkedHashSet<>();
        if (csv == null || csv.isBlank()) {
            return List.of();
        }
        for (String token : csv.split(",")) {
            String trimmed = token.trim();
            if (!trimmed.isEmpty()) {
                try {
                    result.add(Integer.parseInt(trimmed));
                } catch (NumberFormatException ignored) {
                    // ignore malformed token
                }
            }
        }
        return new ArrayList<>(result);
    }

    private static LocalDateTime parseDateTime(String s) {
        if (s == null || s.isBlank()) {
            return null;
        }
        try {
            return LocalDateTime.parse(s);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static long parsePositiveLong(String s, long fallback) {
        try {
            long val = Long.parseLong(s);
            return val > 0 ? val : fallback;
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static long parseNonNegativeLong(String s, long fallback) {
        try {
            long val = Long.parseLong(s);
            return val >= 0 ? val : fallback;
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static String decodeBase64(String encoded) {
        if (encoded == null || encoded.isBlank()) {
            return null;
        }
        try {
            return trimToNull(new String(Base64.getUrlDecoder().decode(encoded), StandardCharsets.UTF_8));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
