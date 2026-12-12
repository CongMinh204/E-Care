package com.ecare.backend.dto.medication;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MedicationDoseResponse {

    private Long doseId;
    private Integer prescriptionId;
    private Integer prescriptionItemId;
    private Integer patientId;
    private String medicineName;
    private String viName;
    private String dosage;
    private String unit;
    private String instructions;
    private LocalDateTime scheduledAt;
    private String status;
    private LocalDateTime confirmedAt;
    private Integer confirmedBy;
}
