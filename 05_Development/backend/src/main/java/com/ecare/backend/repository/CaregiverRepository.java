package com.ecare.backend.repository;

import com.ecare.backend.entity.Caregiver;
import com.ecare.backend.entity.UserStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CaregiverRepository extends JpaRepository<Caregiver, Integer> {

    Optional<Caregiver> findByUser_UserId(Integer userId);

    @Query("""
            select c from Caregiver c
            join fetch c.user u
            where u.status = :status
            order by c.id asc
            """)
    List<Caregiver> findAllByUserStatus(@Param("status") UserStatus status);
}
