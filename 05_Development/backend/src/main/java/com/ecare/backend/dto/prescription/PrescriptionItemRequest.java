package com.ecare.backend.dto.prescription;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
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

    @Positive
    private Integer itemId;

    @NotNull
    @Positive
    private Integer medicineId;

    @Size(max = 200)
    private String medicineName;

    @NotBlank
    @Size(max = 100)
    private String dosage;

    @NotBlank
    @Size(max = 30)
    @Pattern(regexp = "(?s).*\\p{L}.*", message = "unit must contain at least one letter")
    private String unit;

    @NotNull
    @Min(1)
    @Max(12)
    private Integer frequencyPerDay;

    @NotBlank
    @Size(max = 200)
    private String scheduleTimes;

    @NotNull
    @Min(1)
    @Max(90)
    private Integer durationDays;

    @NotBlank
    @Size(max = 2000)
    @Pattern(regexp = "(?s).*\\p{L}.*", message = "instructions must contain at least one letter")
    private String instructions;
}
