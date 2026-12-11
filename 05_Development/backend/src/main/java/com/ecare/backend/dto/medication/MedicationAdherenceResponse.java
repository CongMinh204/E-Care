package com.ecare.backend.dto.medication;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MedicationAdherenceResponse {

    private Integer patientId;
    private LocalDateTime from;
    private LocalDateTime to;
    private long totalDoses;
    private long takenDoses;
    private long missedDoses;
    private long pendingDoses;
    private BigDecimal adherenceRate;
}
