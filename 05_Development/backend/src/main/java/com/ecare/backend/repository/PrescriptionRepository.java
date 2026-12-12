package com.ecare.backend.repository;

import com.ecare.backend.entity.Prescription;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PrescriptionRepository extends JpaRepository<Prescription, Integer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Prescription p WHERE p.prescriptionId = :id")
    Optional<Prescription> findByIdForUpdate(@Param("id") Integer id);

    List<Prescription> findByPatientPatientIdOrderByStartDateDesc(Integer patientId);

    List<Prescription> findByAppointmentId(Integer appointmentId);
}
