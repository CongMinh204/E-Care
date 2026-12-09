package com.ecare.backend.utils;

import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.time.LocalTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MedicationScheduleUtilsTest {

    @Test
    void parsesTrimsDeduplicatesAndSortsScheduleTimes() {
        var times = MedicationScheduleUtils.parseScheduleTimes("20:00, , 8:00,08:00", 2);

        assertThat(times).containsExactly(LocalTime.of(8, 0), LocalTime.of(20, 0));
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", " ", ", ,", "bad", "25:00", "08:00"})
    void rejectsMissingInvalidOrInsufficientScheduleTimes(String scheduleTimes) {
        assertThatThrownBy(() -> MedicationScheduleUtils.parseScheduleTimes(scheduleTimes, 2))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(ints = {0, 1, 3})
    void rejectsMissingOrMismatchedFrequency(Integer frequencyPerDay) {
        assertThatThrownBy(() -> MedicationScheduleUtils.parseScheduleTimes("08:00,20:00", frequencyPerDay))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }
}
