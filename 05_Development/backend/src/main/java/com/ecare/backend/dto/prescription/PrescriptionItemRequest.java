package com.ecare.backend.dto.prescription;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PrescriptionItemRequest {

    @NotBlank
    @Size(max = 200)
    private String medicineName;

    @NotBlank
    @Size(max = 100)
    private String dosage;

    @NotBlank
    @Size(max = 30)
    private String unit;

    @NotNull
    @Min(1)
    private Integer frequencyPerDay;

    @NotBlank
    @Size(max = 200)
    private String scheduleTimes;

    @NotNull
    @Min(1)
    private Integer durationDays;

    private String instructions;
}
