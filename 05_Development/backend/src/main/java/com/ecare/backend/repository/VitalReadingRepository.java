package com.ecare.backend.repository;

import com.ecare.backend.entity.VitalReading;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.List;

public interface VitalReadingRepository extends JpaRepository<VitalReading, Long> {

    @Query("""
            select reading from VitalReading reading
            where reading.patient.patientId = :patientId
              and (reading.heartRate > 0 or reading.spo2 > 0)
            order by reading.measuredAt desc, reading.id desc
            """)
    List<VitalReading> findLatestForPatient(@Param("patientId") Integer patientId, Pageable pageable);

    /** The vital signs recorded for one visit. */
    Optional<VitalReading> findFirstByAppointmentIdOrderByIdDesc(Integer appointmentId);

    List<VitalReading> findByNursingCareOrder_IdOrderByMeasuredAtDesc(Integer nursingCareOrderId);

    boolean existsByNursingCareOrder_Id(Integer nursingCareOrderId);
}
