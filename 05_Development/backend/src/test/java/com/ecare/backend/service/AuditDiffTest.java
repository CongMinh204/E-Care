package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class AuditDiffTest {

    @Test
    void showsOnlyTheFieldsThatChanged() {
        String text = new AuditDiff()
                .change("dosage", "5 mg", "10 mg")
                .change("notes", "same", "same")
                .build("nothing");

        assertThat(text).isEqualTo("dosage: '5 mg' -> '10 mg'");
    }

    @Test
    void emptyAndNullAreTheSameAndNumbersIgnoreTrailingZeros() {
        AuditDiff diff = new AuditDiff()
                .change("notes", null, " ")
                .change("height", new BigDecimal("170.0"), new BigDecimal("170.00"));

        assertThat(diff.isEmpty()).isTrue();
        assertThat(diff.build("no field changed")).isEqualTo("no field changed");
    }
}
