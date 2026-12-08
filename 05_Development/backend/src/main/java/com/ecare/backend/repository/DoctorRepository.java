package com.ecare.backend.repository;

import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.UserStatus;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DoctorRepository extends JpaRepository<Doctor, Integer> {

    /** Doctors whose account has the given status, by name; the account is loaded in the same query. */
    @EntityGraph(attributePaths = "user")
    List<Doctor> findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus status);

    boolean existsByUser_UserId(Integer userId);
}
