package com.ecare.backend.repository;

import com.ecare.backend.entity.CarePlan;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CarePlanRepository extends JpaRepository<CarePlan, Integer> {

    List<CarePlan> findByPatientPatientIdOrderByStartDateDesc(Integer patientId);

    List<CarePlan> findByPatientPatientIdAndStatus(Integer patientId, String status);
}
