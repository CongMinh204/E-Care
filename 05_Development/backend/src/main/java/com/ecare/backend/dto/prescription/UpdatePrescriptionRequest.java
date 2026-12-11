package com.ecare.backend.dto.prescription;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UpdatePrescriptionRequest {

    private String diagnosis;

    @NotNull
    private LocalDate startDate;

    private LocalDate endDate;

    private String notes;

    @NotEmpty
    @Valid
    private List<PrescriptionItemRequest> items;
}
