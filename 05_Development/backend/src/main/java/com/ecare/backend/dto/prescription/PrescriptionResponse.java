package com.ecare.backend.dto.prescription;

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
public class PrescriptionResponse {

    private Integer prescriptionId;
    private Integer patientId;
    private Integer doctorId;
    private String doctorName;
    private Integer appointmentId;
    private String diagnosis;
    private LocalDate startDate;
    private boolean startDateEditable;
    private LocalDate endDate;
    private String notes;
    private String status;
    private List<PrescriptionItemResponse> items;
}
