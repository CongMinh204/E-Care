package com.ecare.backend.repository;

import com.ecare.backend.entity.Staff;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffRepository extends JpaRepository<Staff, Integer> {

    Optional<Staff> findByUser_UserId(Integer userId);
}
