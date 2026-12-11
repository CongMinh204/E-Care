package com.ecare.backend.repository;

import com.ecare.backend.entity.Medicine;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MedicineRepository extends JpaRepository<Medicine, Integer> {

    List<Medicine> findByIsActiveTrueOrderByInnNameAsc();
}
