package com.ecare.backend.repository;

import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import java.util.List;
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

    @Query("""
            select distinct fl.familyMember.user from FamilyLink fl
            where fl.patient.patientId = :patientId
              and fl.status = 'Accepted'
            """)
    List<User> findAcceptedFamilyMemberUsers(@Param("patientId") Integer patientId);

    /** Patients linked to a family member (by the family member's user id) with an accepted link. */
    @Query("""
            select fl.patient from FamilyLink fl
            where fl.familyMember.user.userId = :userId
              and fl.status = 'Accepted'
            order by fl.patient.patientId
            """)
    List<Patient> findAcceptedPatients(@Param("userId") Integer userId);

    @Query("""
            select count(distinct fl.familyMember.familyMemberId) from FamilyLink fl
            where fl.patient.patientId = :patientId
              and fl.status = 'Accepted'
            """)
    long countAcceptedFamilyMembers(@Param("patientId") Integer patientId);
}
