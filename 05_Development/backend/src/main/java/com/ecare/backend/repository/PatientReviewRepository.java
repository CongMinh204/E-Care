package com.ecare.backend.repository;

import com.ecare.backend.entity.PatientReview;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface PatientReviewRepository extends JpaRepository<PatientReview, Long> {
    Optional<PatientReview> findByDoctorIdAndPatientIdAndReviewDate(
            Integer doctorId, Integer patientId, LocalDate reviewDate);

    @Query("""
            select r from PatientReview r join fetch r.appointment a
            where r.doctorId = :doctorId and r.reviewDate = :today
              and a.patient.patientId = r.patientId and a.patient.responsibleDoctorId = :doctorId
            """)
    List<PatientReview> findTodayForDoctor(Integer doctorId, LocalDate today);
}
