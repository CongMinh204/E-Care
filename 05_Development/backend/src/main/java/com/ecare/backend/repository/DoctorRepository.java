package com.ecare.backend.repository;

import com.ecare.backend.entity.Doctor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface DoctorRepository extends JpaRepository<Doctor, Integer> {

    @Query("select d.doctorId from Doctor d where d.user.userId = :userId")
    Optional<Integer> findDoctorIdByUserId(@Param("userId") Integer userId);

    @Query("select d.user.fullName from Doctor d where d.doctorId = :doctorId")
    Optional<String> findDoctorFullName(@Param("doctorId") Integer doctorId);
}
