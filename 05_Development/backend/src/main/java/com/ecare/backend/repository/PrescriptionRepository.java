package com.ecare.backend.repository;

import com.ecare.backend.entity.Prescription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PrescriptionRepository extends JpaRepository<Prescription, Integer> {

    List<Prescription> findByPatientPatientIdOrderByStartDateDesc(Integer patientId);

    List<Prescription> findByAppointmentId(Integer appointmentId);

    List<Prescription> findByAppointmentIdIn(java.util.Collection<Integer> appointmentIds);
}
