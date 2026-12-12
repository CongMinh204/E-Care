package com.ecare.backend.repository;

import com.ecare.backend.entity.MedicationDose;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface MedicationDoseRepository extends JpaRepository<MedicationDose, Long> {

    List<MedicationDose> findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(
            Integer patientId, LocalDateTime from, LocalDateTime to);

    @Query("""
            SELECT MIN(d.scheduledAt) FROM MedicationDose d
            WHERE d.patient.patientId = :patientId AND d.scheduledAt <= :to
            """)
    LocalDateTime findEarliestScheduledAt(@Param("patientId") Integer patientId, @Param("to") LocalDateTime to);

    @Query("""
            SELECT d FROM MedicationDose d WHERE d.status = :status AND d.scheduledAt < :cutoff
            ORDER BY d.prescriptionItem.prescription.prescriptionId, d.doseId
            """)
    List<MedicationDose> findByStatusAndScheduledAtBefore(
            @Param("status") String status, @Param("cutoff") LocalDateTime cutoff);

    @Query("SELECT d.prescriptionItem.prescription.prescriptionId FROM MedicationDose d WHERE d.doseId = :id")
    Optional<Integer> findPrescriptionIdByDoseId(@Param("id") Long id);

    @Modifying
    @Query("""
            UPDATE MedicationDose d SET d.status = 'Missed'
            WHERE d.doseId = :id AND d.status = 'Pending' AND d.scheduledAt < :cutoff
            """)
    int markMissedIfPending(@Param("id") Long id, @Param("cutoff") LocalDateTime cutoff);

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

    boolean existsByPrescriptionItemPrescriptionPrescriptionIdAndStatusIn(
            Integer prescriptionId, List<String> statuses);
}
