package com.ecare.backend.repository;

import com.ecare.backend.entity.VitalReading;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.List;

public interface VitalReadingRepository extends JpaRepository<VitalReading, Long> {

    @Query("""
            select reading from VitalReading reading
            where reading.patient.patientId = :patientId
              and reading.device is not null
              and reading.appointmentId is null
              and (reading.heartRate > 0 or reading.spo2 > 0)
            order by reading.measuredAt desc, reading.id desc
            """)
    List<VitalReading> findLatestWatchForPatient(@Param("patientId") Integer patientId, Pageable pageable);

    /** The vital signs recorded for one visit. */
    Optional<VitalReading> findFirstByAppointmentIdOrderByIdDesc(Integer appointmentId);

    /** Readings of the device's current patient only: a reassigned watch must not show the previous patient's data. */
    @Query("""
            SELECT v FROM VitalReading v
            WHERE v.device.id = :deviceId AND v.patient.patientId = :patientId AND v.measuredAt >= :from
            ORDER BY v.measuredAt ASC
            """)
    List<VitalReading> findHistoryByDevice(@Param("deviceId") Integer deviceId, @Param("patientId") Integer patientId,
                                           @Param("from") LocalDateTime from);

    @Query("""
            SELECT v FROM VitalReading v
            WHERE v.device.id = :deviceId AND v.patient.patientId = :patientId
            ORDER BY v.measuredAt DESC
            """)
    List<VitalReading> findLatestByDevice(@Param("deviceId") Integer deviceId, @Param("patientId") Integer patientId,
                                          Pageable pageable);

    /** Latest saved reading time of each device: rows of [deviceId, measuredAt]. */
    @Query("select v.device.id, max(v.measuredAt) from VitalReading v where v.device is not null group by v.device.id")
    List<Object[]> findLastReadingTimePerDevice();
}
