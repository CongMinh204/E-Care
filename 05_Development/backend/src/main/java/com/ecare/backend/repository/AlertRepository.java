package com.ecare.backend.repository;

import com.ecare.backend.entity.Alert;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AlertRepository extends JpaRepository<Alert, Long> {

    @Query("SELECT a FROM Alert a WHERE a.patient.patientId = :patientId ORDER BY a.triggeredAt DESC")
    List<Alert> findByPatientIdOrderByTriggeredAtDesc(@Param("patientId") Integer patientId);

    @Query("SELECT a FROM Alert a WHERE a.patient.patientId = :patientId AND a.alertType = :alertType AND a.state = :state")
    List<Alert> findByPatientIdAndAlertTypeAndState(
            @Param("patientId") Integer patientId,
            @Param("alertType") String alertType,
            @Param("state") String state);
}