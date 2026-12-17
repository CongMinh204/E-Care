package com.ecare.backend.repository;

import com.ecare.backend.entity.AlertThreshold;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AlertThresholdRepository extends JpaRepository<AlertThreshold, Integer> {

    /** Personal thresholds of one patient (one row per vital type). */
    List<AlertThreshold> findByPatientPatientId(Integer patientId);

    List<AlertThreshold> findByPatientPatientIdIn(Collection<Integer> patientIds);
}
