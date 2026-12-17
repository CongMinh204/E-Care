package com.ecare.backend.repository;

import com.ecare.backend.entity.FamilyLink;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FamilyLinkRepository extends JpaRepository<FamilyLink, Integer> {

    @Query("""
            select fl from FamilyLink fl
            join fetch fl.familyMember fm
            join fetch fm.user
            where fl.patient.patientId = :patientId
              and fl.status = 'Accepted'
              and fl.primaryContact = true
            """)
    List<FamilyLink> findAcceptedPrimaryContactsByPatientId(@Param("patientId") Integer patientId);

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

    @Query("""
            select fl from FamilyLink fl
            join fetch fl.familyMember fm
            join fetch fm.user
            join fetch fl.patient
            where fl.patient.patientId = :patientId
              and fl.status in ('Pending', 'Accepted')
            order by fl.requestedAt desc, fl.familyLinkId desc
            """)
    List<FamilyLink> findActiveOrPendingByPatientId(@Param("patientId") Integer patientId);

    @Query("""
            select fl from FamilyLink fl
            join fetch fl.familyMember fm
            join fetch fm.user
            join fetch fl.patient
            where fl.familyMember.familyMemberId = :familyMemberId
              and fl.status in ('Pending', 'Accepted')
            order by fl.requestedAt desc, fl.familyLinkId desc
            """)
    List<FamilyLink> findActiveOrPendingByFamilyMemberId(@Param("familyMemberId") Integer familyMemberId);

    boolean existsByFamilyMember_FamilyMemberIdAndPatient_PatientIdAndStatusIn(
            Integer familyMemberId, Integer patientId, Collection<String> statuses);

    @Query("""
            select fl from FamilyLink fl
            join fetch fl.familyMember fm
            join fetch fm.user
            join fetch fl.patient
            where fl.familyLinkId = :id
            """)
    Optional<FamilyLink> findDetailedById(@Param("id") Integer id);

    @Query("""
            select fl from FamilyLink fl
            where fl.patient.patientId = :patientId
              and fl.status = 'Accepted'
            order by fl.familyLinkId asc
            """)
    List<FamilyLink> findAcceptedByPatientIdOrderByIdAsc(@Param("patientId") Integer patientId);
}
