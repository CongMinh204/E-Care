package com.ecare.backend.repository;

import com.ecare.backend.entity.PrescriptionItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PrescriptionItemRepository extends JpaRepository<PrescriptionItem, Integer> {

    List<PrescriptionItem> findByPrescriptionPrescriptionId(Integer prescriptionId);

    List<PrescriptionItem> findByPrescriptionPrescriptionIdIn(java.util.Collection<Integer> prescriptionIds);
}
