package com.ecare.backend.repository;

import com.ecare.backend.entity.Nurse;
import com.ecare.backend.entity.UserStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NurseRepository extends JpaRepository<Nurse, Integer> {

    Optional<Nurse> findByUser_UserId(Integer userId);

    boolean existsByLicenseNumberIgnoreCase(String licenseNumber);

    @Query("""
            select n from Nurse n
            join fetch n.user u
            where u.status = :status
            order by n.id asc
            """)
    List<Nurse> findAllByUserStatus(@Param("status") UserStatus status);
}
