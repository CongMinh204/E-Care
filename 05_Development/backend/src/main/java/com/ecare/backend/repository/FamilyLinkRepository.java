package com.ecare.backend.repository;

import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface FamilyLinkRepository extends JpaRepository<FamilyLink, Integer> {

    @Query("""
            select count(fl) > 0 from FamilyLink fl
            where fl.familyMember.user.userId = :userId
              and fl.patient.patientId = :patientId
              and fl.status = 'Accepted'
            """)
    boolean hasAcceptedFamilyLink(@Param("userId") Integer userId, @Param("patientId") Integer patientId);

    @Query("""
            select distinct fl.familyMember.user from FamilyLink fl
            where fl.patient.patientId = :patientId
              and fl.status = 'Accepted'
            """)
    List<User> findAcceptedFamilyMemberUsers(@Param("patientId") Integer patientId);
}
