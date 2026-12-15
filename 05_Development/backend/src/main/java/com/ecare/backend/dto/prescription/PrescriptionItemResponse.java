package com.ecare.backend.dto.prescription;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PrescriptionItemResponse {

    private Integer itemId;
    private Integer medicineId;
    @Builder.Default
    private boolean current = true;
    private String medicineName;
    private String viName;
    private String dosage;
    private String unit;
    private Integer frequencyPerDay;
    private String scheduleTimes;
    private Integer durationDays;
    private String instructions;
}
