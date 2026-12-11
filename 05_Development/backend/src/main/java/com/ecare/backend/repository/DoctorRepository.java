package com.ecare.backend.repository;

import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.UserStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DoctorRepository extends JpaRepository<Doctor, Integer> {

    @Query("select d.doctorId from Doctor d where d.user.userId = :userId")
    Optional<Integer> findDoctorIdByUserId(@Param("userId") Integer userId);

    @Query("select d.user.fullName from Doctor d where d.doctorId = :doctorId")
    Optional<String> findDoctorFullName(@Param("doctorId") Integer doctorId);

    /** Doctors whose account has the given status, by name; the account is loaded in the same query. */
    @EntityGraph(attributePaths = "user")
    List<Doctor> findAllByUser_StatusOrderByUser_FullNameAsc(UserStatus status);

    Optional<Doctor> findByUser_UserId(Integer userId);

    boolean existsByLicenseNumberIgnoreCase(String licenseNumber);

    boolean existsByUser_UserId(Integer userId);

    /** Loads and locks the doctor row so that two bookings for the same doctor run one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from Doctor d join fetch d.user where d.doctorId = :doctorId")
    Optional<Doctor> lockById(@Param("doctorId") Integer doctorId);
}
