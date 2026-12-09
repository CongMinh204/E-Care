package com.ecare.backend.repository;

import com.ecare.backend.entity.CaregiverTaskType;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CaregiverTaskTypeRepository extends JpaRepository<CaregiverTaskType, Integer> {

    List<CaregiverTaskType> findByIsActiveTrueOrderByTaskNameAsc();

    List<CaregiverTaskType> findAllByOrderByIdAsc();
}
