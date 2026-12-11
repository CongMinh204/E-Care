package com.ecare.backend.repository;

import com.ecare.backend.entity.Caregiver;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CaregiverRepository extends JpaRepository<Caregiver, Integer> {

    Optional<Caregiver> findByUser_UserId(Integer userId);
}
