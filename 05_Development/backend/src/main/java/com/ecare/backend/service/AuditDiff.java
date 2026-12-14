package com.ecare.backend.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/** Builds the "details" text of an audit entry that shows which field changed, from what, to what. */
final class AuditDiff {

    private final List<String> parts = new ArrayList<>();

    /** Adds "label: 'before' -> 'after'" when the two values differ (null and blank count as empty). */
    AuditDiff change(String label, Object before, Object after) {
        String b = text(before);
        String a = text(after);
        if (!Objects.equals(a, b)) {
            parts.add(label + ": '" + b + "' -> '" + a + "'");
        }
        return this;
    }

    /** Adds a free line, for example the item list before and after a prescription change. */
    AuditDiff line(String text) {
        parts.add(text);
        return this;
    }

    boolean isEmpty() {
        return parts.isEmpty();
    }

    String build(String fallback) {
        return parts.isEmpty() ? fallback : String.join("; ", parts);
    }

    private static String text(Object value) {
        if (value instanceof java.math.BigDecimal number) {
            return number.stripTrailingZeros().toPlainString();
        }
        return value == null ? "" : value.toString().trim();
    }
}
