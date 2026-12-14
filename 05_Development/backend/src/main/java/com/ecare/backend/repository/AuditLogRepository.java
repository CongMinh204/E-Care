package com.ecare.backend.repository;

import com.ecare.backend.entity.AuditLog;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import com.ecare.backend.entity.UserRole;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    /** True when the same person already did the same action on the same target since {@code since}. */
    @Query("select count(a) > 0 from AuditLog a where a.actorUserId = :actorUserId and a.actionType = :actionType "
            + "and a.targetEntity = :targetEntity and a.createdAt >= :since "
            + "and ((:targetId is null and a.targetId is null) or a.targetId = :targetId)")
    boolean existsRecent(@Param("actorUserId") Integer actorUserId, @Param("actionType") String actionType,
                         @Param("targetEntity") String targetEntity, @Param("targetId") Long targetId,
                         @Param("since") LocalDateTime since);

    /**
     * Audit log screen: entries with the account that did them (none for a failed login with an unknown account),
     * newest first. The pattern (or null) is matched on the person's name (accent-insensitive), phone and email,
     * on the typed identifier and on the target name. patientIds is only used when filterPatient is true, and
     * actionCodes when filterAction is true.
     * Rows are {AuditLog, User or null}.
     */
    @Query(value = """
            select a, u from AuditLog a left join User u on u.userId = a.actorUserId
            where (:role is null or u.role = :role)
              and (:filterAction = false or a.actionType in :actionCodes)
              and a.createdAt >= :from and a.createdAt < :to
              and (:filterPatient = false or a.patientId in :patientIds)
              and (:accountId is null or a.actorUserId = :accountId
                   or (a.targetEntity = 'User' and a.targetId = :accountLong))
              and (:ip is null or a.ipAddress = :ip)
              and (:notResponsiblePattern is null or a.details like :notResponsiblePattern escape '\\')
              and (:pattern is null
                   or replace(collate(u.fullName as Latin1_General_CI_AI), 'đ', 'd') like :pattern escape '\\'
                   or u.phone like :pattern escape '\\'
                   or u.email like :pattern escape '\\'
                   or a.attemptedIdentifier like :pattern escape '\\'
                   or a.targetEntity like :pattern escape '\\')
            order by a.createdAt desc, a.logId desc
            """, countQuery = """
            select count(a) from AuditLog a left join User u on u.userId = a.actorUserId
            where (:role is null or u.role = :role)
              and (:filterAction = false or a.actionType in :actionCodes)
              and a.createdAt >= :from and a.createdAt < :to
              and (:filterPatient = false or a.patientId in :patientIds)
              and (:accountId is null or a.actorUserId = :accountId
                   or (a.targetEntity = 'User' and a.targetId = :accountLong))
              and (:ip is null or a.ipAddress = :ip)
              and (:notResponsiblePattern is null or a.details like :notResponsiblePattern escape '\\')
              and (:pattern is null
                   or replace(collate(u.fullName as Latin1_General_CI_AI), 'đ', 'd') like :pattern escape '\\'
                   or u.phone like :pattern escape '\\'
                   or u.email like :pattern escape '\\'
                   or a.attemptedIdentifier like :pattern escape '\\'
                   or a.targetEntity like :pattern escape '\\')
            """)
    Page<Object[]> search(@Param("role") UserRole role, @Param("filterAction") boolean filterAction,
                          @Param("actionCodes") Collection<String> actionCodes,
                          @Param("from") LocalDateTime from, @Param("to") LocalDateTime to,
                          @Param("filterPatient") boolean filterPatient,
                          @Param("patientIds") Collection<Integer> patientIds,
                          @Param("accountId") Integer accountId, @Param("accountLong") Long accountLong,
                          @Param("ip") String ip,
                          @Param("notResponsiblePattern") String notResponsiblePattern,
                          @Param("pattern") String pattern, Pageable pageable);

    /** Failed logins in a period, oldest first, with the account when there is one. Rows are {AuditLog, User or null}. */
    @Query("""
            select a, u from AuditLog a left join User u on u.userId = a.actorUserId
            where a.actionType = 'LOGIN_FAILED' and a.createdAt >= :from and a.createdAt < :to
            order by a.createdAt asc, a.logId asc
            """)
    List<Object[]> findFailedLogins(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to,
                                    Pageable pageable);

    /** Successful logins of these accounts in a period, oldest first. */
    @Query("""
            select a from AuditLog a
            where a.actionType = 'LOGIN' and a.actorUserId in :accountIds
              and a.createdAt >= :from and a.createdAt < :to
            order by a.createdAt asc
            """)
    List<AuditLog> findLogins(@Param("accountIds") Collection<Integer> accountIds,
                              @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** Every action code that appears in the log (done by an account of this role, when a role is given). */
    @Query("""
            select distinct a.actionType from AuditLog a left join User u on u.userId = a.actorUserId
            where :role is null or u.role = :role
            order by a.actionType
            """)
    List<String> findActionTypes(@Param("role") UserRole role);
}
