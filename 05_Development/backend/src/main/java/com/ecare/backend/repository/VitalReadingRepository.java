package com.ecare.backend.repository;

import com.ecare.backend.entity.VitalReading;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VitalReadingRepository extends JpaRepository<VitalReading, Long> {

    List<VitalReading> findByNursingCareOrder_IdOrderByMeasuredAtDesc(Integer nursingCareOrderId);

    boolean existsByNursingCareOrder_Id(Integer nursingCareOrderId);
}
