package com.ecare.backend.dto.report;

import java.time.LocalDate;
import java.util.List;

/** Staff report of doctors (ST_BaoCaoBacSi): patients managed now and visits in the chosen period. */
public record DoctorOperationReportResponse(
        LocalDate fromDate,
        LocalDate toDate,
        List<DoctorRow> doctors,
        Totals totals) {

    /** One doctor. managedPatients is the number now; the other numbers are for the period. */
    public record DoctorRow(
            Integer doctorId,
            String doctorName,
            String specialty,
            String room,
            boolean active,
            long managedPatients,
            long completedVisits,
            long examinedPatients,
            long cancelledVisits,
            long noShowVisits) {
    }

    /** examinedPatients counts each patient once, even when seen by several doctors. */
    public record Totals(
            long managedPatients,
            long completedVisits,
            long examinedPatients,
            long cancelledVisits,
            long noShowVisits) {
    }
}
