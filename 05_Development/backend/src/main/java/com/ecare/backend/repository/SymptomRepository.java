package com.ecare.backend.repository;

import com.ecare.backend.entity.Symptom;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SymptomRepository extends JpaRepository<Symptom, Integer> {

    List<Symptom> findAllByOrderByIdAsc();
}
