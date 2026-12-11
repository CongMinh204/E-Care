package com.ecare.backend.repository;

import com.ecare.backend.entity.VitalReading;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface VitalReadingRepository extends JpaRepository<VitalReading, Long> {

    /** The vital signs the doctor measured at one visit (one reading per visit). */
    Optional<VitalReading> findFirstByAppointmentIdOrderByIdDesc(Integer appointmentId);
}
