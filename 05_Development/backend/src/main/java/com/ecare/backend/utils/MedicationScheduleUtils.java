package com.ecare.backend.utils;

import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Parses and validates medication schedule times. */
public final class MedicationScheduleUtils {

    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("H:mm");

    private MedicationScheduleUtils() {
    }

    public static List<LocalTime> parseScheduleTimes(String scheduleTimes, Integer frequencyPerDay) {
        if (scheduleTimes == null || scheduleTimes.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "scheduleTimes is required");
        }
        String[] tokens = scheduleTimes.split(",");
        Set<LocalTime> uniqueTimes = new LinkedHashSet<>();
        for (String token : tokens) {
            String trimmed = token.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            try {
                uniqueTimes.add(LocalTime.parse(trimmed, TIME_FORMATTER));
            } catch (DateTimeParseException ex) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR,
                        "Invalid schedule time '" + trimmed + "'; expected HH:mm");
            }
        }
        if (uniqueTimes.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "scheduleTimes must contain at least one valid time");
        }
        if (frequencyPerDay == null || uniqueTimes.size() != frequencyPerDay) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Number of distinct scheduleTimes must match frequencyPerDay");
        }
        return uniqueTimes.stream().sorted().toList();
    }
}
