package com.ecare.backend.repository;

import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface AlertRepository extends JpaRepository<Alert, Long> {

    interface PatientSeverity {
        Integer getPatientId();
        Long getCriticalCount();
        Long getWarningCount();
        Long getOpenCount();
        Long getAcknowledgedCount();
    }

    @Query("""
            select a.patient.patientId as patientId,
                   sum(case when a.severity = 'Critical' then 1 else 0 end) as criticalCount,
                   sum(case when a.severity = 'Warning' then 1 else 0 end) as warningCount,
                   sum(case when a.state = 'Open' then 1 else 0 end) as openCount,
                   sum(case when a.state = 'Acknowledged' then 1 else 0 end) as acknowledgedCount
            from Alert a
            where a.patient.responsibleDoctorId = :doctorId and a.state in ('Open', 'Acknowledged')
            group by a.patient.patientId
            """)
    List<PatientSeverity> findUnresolvedSummaryForDoctor(@Param("doctorId") Integer doctorId);

    @Query("""
            select a from Alert a
            where a.patient.patientId = :patientId and a.state in ('Open', 'Acknowledged')
            order by case when a.severity = 'Critical' then 0 else 1 end, a.triggeredAt desc, a.id desc
            """)
    List<Alert> findUnresolvedForPatient(@Param("patientId") Integer patientId);

    Optional<Alert> findByIdAndPatientPatientId(Long id, Integer patientId);

    @Query("""
            select a from Alert a where a.patient.patientId = :patientId
              and a.alertType in ('Vital Sign', 'Fall', 'SOS')
            order by a.triggeredAt desc, a.id desc
            """)
    List<Alert> findWatchAlerts(@Param("patientId") Integer patientId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select a from Alert a where a.patient.patientId = :patientId
              and a.alertType = :alertType
              and (a.vitalType = :vitalType or (a.vitalType is null and :vitalType is null))
              and a.state in ('Open', 'Acknowledged')
            order by a.id
            """)
    List<Alert> findMatchingUnresolvedForUpdate(@Param("patientId") Integer patientId,
                                               @Param("alertType") String alertType,
                                               @Param("vitalType") String vitalType);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update Alert a set a.state = 'Acknowledged', a.acknowledgedBy = :actor
            where a.id = :alertId and a.patient.patientId = :patientId and a.state = 'Open'
              and exists (select f.familyLinkId from FamilyLink f
                          where f.patient.patientId = :patientId and f.familyMember.user = :actor
                            and f.status = 'Accepted')
            """)
    int acknowledgeForFamily(@Param("patientId") Integer patientId, @Param("alertId") Long alertId,
                             @Param("actor") User actor);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update Alert a set a.state = 'Acknowledged', a.acknowledgedBy = :actor
            where a.id = :alertId and a.patient.patientId = :patientId and a.state = 'Open'
              and exists (select p.patientId from Patient p
                          where p.patientId = :patientId and p.responsibleDoctorId = :doctorId)
            """)
    int acknowledge(@Param("patientId") Integer patientId, @Param("alertId") Long alertId,
                    @Param("doctorId") Integer doctorId,
                    @Param("actor") User actor);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update Alert a set a.state = 'Resolved', a.resolvedBy = :actor, a.resolutionNote = :note
            where a.id = :alertId and a.patient.patientId = :patientId and a.state in ('Open', 'Acknowledged')
              and exists (select p.patientId from Patient p
                          where p.patientId = :patientId and p.responsibleDoctorId = :doctorId)
            """)
    int resolve(@Param("patientId") Integer patientId, @Param("alertId") Long alertId,
                @Param("doctorId") Integer doctorId,
                @Param("actor") User actor, @Param("note") String note);

    List<Alert> findByTriggeredAtBetween(LocalDateTime from, LocalDateTime to);

    @Query("SELECT a FROM Alert a WHERE a.patient.patientId = :patientId ORDER BY a.triggeredAt DESC")
    List<Alert> findByPatientIdOrderByTriggeredAtDesc(@Param("patientId") Integer patientId);

    @Query("SELECT a FROM Alert a WHERE a.patient.patientId = :patientId AND a.alertType = :alertType AND a.state = :state")
    List<Alert> findByPatientIdAndAlertTypeAndState(
            @Param("patientId") Integer patientId,
            @Param("alertType") String alertType,
            @Param("state") String state);
}
