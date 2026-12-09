package com.ecare.backend.repository;

import com.ecare.backend.entity.MedicationDose;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface MedicationDoseRepository extends JpaRepository<MedicationDose, Long> {

    List<MedicationDose> findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(
            Integer patientId, LocalDateTime from, LocalDateTime to);

    List<MedicationDose> findByStatusAndScheduledAtBefore(String status, LocalDateTime cutoff);

    List<MedicationDose> findByStatusAndScheduledAtBetween(
            String status, LocalDateTime from, LocalDateTime to);

    void deleteByPrescriptionItemPrescriptionPrescriptionIdAndStatusAndScheduledAtAfter(
            Integer prescriptionId, String status, LocalDateTime after);
}
