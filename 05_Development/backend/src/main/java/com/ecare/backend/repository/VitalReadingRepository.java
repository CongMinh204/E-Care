package com.ecare.backend.repository;

import com.ecare.backend.entity.VitalReading;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface VitalReadingRepository extends JpaRepository<VitalReading, Long> {

    @Query("SELECT v FROM VitalReading v WHERE v.device.id = :deviceId AND v.measuredAt >= :from ORDER BY v.measuredAt ASC")
    List<VitalReading> findHistoryByDevice(@Param("deviceId") Integer deviceId, @Param("from") LocalDateTime from);

    @Query("SELECT v FROM VitalReading v WHERE v.device.id = :deviceId ORDER BY v.measuredAt DESC")
    List<VitalReading> findLatestByDevice(@Param("deviceId") Integer deviceId, Pageable pageable);
}