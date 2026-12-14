package com.ecare.backend.repository;

import com.ecare.backend.entity.AuditLog;
import java.time.LocalDateTime;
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
     * Audit log screen: entries with the account that did them, newest first. The pattern (or null) is matched on
     * the person's name (accent-insensitive), phone and email, and on the target name.
     * Rows are {AuditLog, User}.
     */
    @Query(value = """
            select a, u from AuditLog a join User u on u.userId = a.actorUserId
            where (:role is null or u.role = :role)
              and (:action is null or a.actionType = :action)
              and a.createdAt >= :from and a.createdAt < :to
              and (:pattern is null
                   or replace(collate(u.fullName as Latin1_General_CI_AI), 'đ', 'd') like :pattern escape '\\'
                   or u.phone like :pattern escape '\\'
                   or u.email like :pattern escape '\\'
                   or a.targetEntity like :pattern escape '\\')
            order by a.createdAt desc, a.logId desc
            """, countQuery = """
            select count(a) from AuditLog a join User u on u.userId = a.actorUserId
            where (:role is null or u.role = :role)
              and (:action is null or a.actionType = :action)
              and a.createdAt >= :from and a.createdAt < :to
              and (:pattern is null
                   or replace(collate(u.fullName as Latin1_General_CI_AI), 'đ', 'd') like :pattern escape '\\'
                   or u.phone like :pattern escape '\\'
                   or u.email like :pattern escape '\\'
                   or a.targetEntity like :pattern escape '\\')
            """)
    Page<Object[]> search(@Param("role") UserRole role, @Param("action") String action,
                          @Param("from") LocalDateTime from, @Param("to") LocalDateTime to,
                          @Param("pattern") String pattern, Pageable pageable);

    /** Every action code that appears in the log, for the filter list. */
    @Query("select distinct a.actionType from AuditLog a order by a.actionType")
    List<String> findActionTypes();
}
