package com.ecare.backend.repository;

import com.ecare.backend.entity.MedicationDose;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface MedicationDoseRepository extends JpaRepository<MedicationDose, Long> {

    List<MedicationDose> findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(
            Integer patientId, LocalDateTime from, LocalDateTime to);

    List<MedicationDose> findByStatusAndScheduledAtBefore(String status, LocalDateTime cutoff);

    List<MedicationDose> findByStatusAndScheduledAtBetween(
            String status, LocalDateTime from, LocalDateTime to);

    @Modifying
    @Query("""
            DELETE FROM MedicationDose d
            WHERE d.prescriptionItem IN (
                SELECT i FROM PrescriptionItem i
                WHERE i.prescription.prescriptionId = :prescriptionId
            )
            AND d.status = :status
            AND d.scheduledAt > :after
            """)
    void deleteFutureDoses(
            @Param("prescriptionId") Integer prescriptionId,
            @Param("status") String status,
            @Param("after") LocalDateTime after);

    boolean existsByPrescriptionItemItemId(Integer itemId);
}
