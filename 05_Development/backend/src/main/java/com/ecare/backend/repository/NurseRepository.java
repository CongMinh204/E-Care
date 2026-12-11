package com.ecare.backend.repository;

import com.ecare.backend.entity.Nurse;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NurseRepository extends JpaRepository<Nurse, Integer> {

    Optional<Nurse> findByUser_UserId(Integer userId);

    boolean existsByLicenseNumberIgnoreCase(String licenseNumber);
}
