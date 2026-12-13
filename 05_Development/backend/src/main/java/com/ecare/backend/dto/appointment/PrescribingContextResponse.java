package com.ecare.backend.dto.appointment;

import com.ecare.backend.dto.prescription.PrescriptionItemResponse;
import java.util.List;

/**
 * What the examining doctor needs next to the prescription part of the exam note: the patient's allergies
 * (from the medical record) and the medicines of the patient's active prescriptions, to prescribe them again.
 * {@code responsibleDoctor}: only the responsible doctor's new prescription replaces the current one.
 */
public record PrescribingContextResponse(String allergies, List<PrescriptionItemResponse> currentMedicines,
                                         boolean responsibleDoctor) {
}
