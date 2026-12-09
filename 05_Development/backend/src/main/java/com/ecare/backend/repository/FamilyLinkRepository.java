package com.ecare.backend.repository;

import com.ecare.backend.entity.FamilyLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FamilyLinkRepository extends JpaRepository<FamilyLink, Integer> {

    @Query("""
            select count(fl) > 0 from FamilyLink fl
            where fl.familyMember.user.userId = :userId
              and fl.patient.patientId = :patientId
              and fl.status = 'Accepted'
            """)
    boolean hasAcceptedFamilyLink(@Param("userId") Integer userId, @Param("patientId") Integer patientId);
}
