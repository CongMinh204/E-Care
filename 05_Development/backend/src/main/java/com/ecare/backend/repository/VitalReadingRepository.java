package com.ecare.backend.repository;

import com.ecare.backend.entity.VitalReading;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VitalReadingRepository extends JpaRepository<VitalReading, Long> {

    /** The vital signs the doctor measured at one visit (one reading per visit). */
    Optional<VitalReading> findFirstByAppointmentIdOrderByIdDesc(Integer appointmentId);

    List<VitalReading> findByNursingCareOrder_IdOrderByMeasuredAtDesc(Integer nursingCareOrderId);

    boolean existsByNursingCareOrder_Id(Integer nursingCareOrderId);
}
