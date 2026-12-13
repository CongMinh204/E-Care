package com.ecare.backend.service;

import com.ecare.backend.entity.CaregiverTaskType;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Encodes/decodes hourly rate and multi-service booking metadata into existing
 * CaregiverTaskType.description and CaregiverTask.request_note columns without
 * altering the shared SQL Server schema.
 */
public final class CareTaskMetadataHelper {

    public static final long DEFAULT_HOURLY_RATE = 100_000L;

    private static final Pattern CATALOG_RATE_PATTERN =
            Pattern.compile("^\\[RATE:(\\d+)](?:\\r?\\n)?(.*)", Pattern.DOTALL);

    private static final Pattern TASK_META_PATTERN =
            Pattern.compile("^\\[\\[ITEMS:([0-9,]+)\\|RATE:(\\d+)\\|COST:(\\d+)]](?:\\r?\\n)?(.*)", Pattern.DOTALL);

    private CareTaskMetadataHelper() {
    }

    public record ParsedCatalog(long hourlyRate, String cleanDescription) {
    }

    public record ParsedTaskMeta(
            List<Integer> serviceIds,
            long hourlyRateTotal,
            long estimatedCost,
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
        String idsPart = serviceIds.stream().map(String::valueOf).reduce((a, b) -> a + "," + b).orElse("");
        String header = "[[ITEMS:" + idsPart + "|RATE:" + Math.max(0L, hourlyRateTotal)
                + "|COST:" + Math.max(0L, estimatedCost) + "]]";
        String note = trimToNull(stripTaskMetaPrefix(cleanNote));
        return note == null ? header : header + "\n" + note;
    }

    public static ParsedTaskMeta parseTaskRequestNote(
            String rawNote, CaregiverTaskType primaryType, LocalDateTime start, LocalDateTime end) {
        if (rawNote != null) {
            Matcher m = TASK_META_PATTERN.matcher(rawNote);
            if (m.matches()) {
                List<Integer> ids = parseIdList(m.group(1));
                if (ids.isEmpty() && primaryType != null) {
                    ids = List.of(primaryType.getId());
                }
                long rate = parsePositiveLong(m.group(2), DEFAULT_HOURLY_RATE);
                long cost = parseNonNegativeLong(m.group(3), computeCost(rate, start, end));
                return new ParsedTaskMeta(ids, rate, cost, trimToNull(m.group(4)));
            }
        }
        List<Integer> fallbackIds = primaryType != null ? List.of(primaryType.getId()) : List.of();
        long fallbackRate = primaryType != null
                ? parseCatalogDescription(primaryType.getDescription()).hourlyRate()
                : DEFAULT_HOURLY_RATE;
        long fallbackCost = computeCost(fallbackRate, start, end);
        return new ParsedTaskMeta(fallbackIds, fallbackRate, fallbackCost, trimToNull(rawNote));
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
        return m.matches() ? m.group(4) : raw;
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

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
