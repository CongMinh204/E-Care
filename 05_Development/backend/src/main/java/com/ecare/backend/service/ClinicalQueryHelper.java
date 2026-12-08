package com.ecare.backend.service;

import com.ecare.backend.dto.medicalrecord.AppointmentSummaryDto;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Read-only native queries to tables owned by M1/M3/M5 (User, Doctor, FamilyLink, Appointment)
 * plus a temporary audit hook matching M1's AuditLogService.record(...) signature.
 */
@Component
public class ClinicalQueryHelper {

    private static final Logger log = LoggerFactory.getLogger(ClinicalQueryHelper.class);

    public record UserInfo(Integer userId, String fullName, String phone, String email) {
    }

    @PersistenceContext
    private EntityManager entityManager;

    public Optional<Integer> findDoctorIdByUserId(Integer userId) {
        if (userId == null) {
            return Optional.empty();
        }
        List<?> rows = entityManager.createNativeQuery(
                        "SELECT doctor_id FROM [Doctor] WHERE user_id = :userId")
                .setParameter("userId", userId)
                .getResultList();
        if (rows.isEmpty() || rows.get(0) == null) {
            return Optional.empty();
        }
        return Optional.of(((Number) rows.get(0)).intValue());
    }

    public boolean hasAcceptedFamilyLink(Integer familyUserId, Integer patientId) {
        if (familyUserId == null || patientId == null) {
            return false;
        }
        List<?> rows = entityManager.createNativeQuery(
                        "SELECT COUNT(1) FROM [FamilyLink] fl "
                                + "JOIN [FamilyMember] fm ON fm.family_member_id = fl.family_member_id "
                                + "WHERE fm.user_id = :userId AND fl.patient_id = :patientId AND fl.status = 'Accepted'")
                .setParameter("userId", familyUserId)
                .setParameter("patientId", patientId)
                .getResultList();
        return !rows.isEmpty() && rows.get(0) != null && ((Number) rows.get(0)).intValue() > 0;
    }

    public Optional<UserInfo> findUserById(Integer userId) {
        if (userId == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(findUsersByIds(List.of(userId)).get(userId));
    }

    @SuppressWarnings("unchecked")
    public Map<Integer, UserInfo> findUsersByIds(Collection<Integer> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Collections.emptyMap();
        }
        List<Object[]> rows = entityManager.createNativeQuery(
                        "SELECT user_id, full_name, phone, email FROM [User] WHERE user_id IN (:userIds)")
                .setParameter("userIds", userIds)
                .getResultList();

        Map<Integer, UserInfo> result = new HashMap<>();
        for (Object[] row : rows) {
            Integer id = ((Number) row[0]).intValue();
            result.put(id, new UserInfo(id, (String) row[1], (String) row[2], (String) row[3]));
        }
        return result;
    }

    public Optional<String> findDoctorFullName(Integer doctorId) {
        if (doctorId == null) {
            return Optional.empty();
        }
        List<?> rows = entityManager.createNativeQuery(
                        "SELECT u.full_name FROM [Doctor] d "
                                + "JOIN [User] u ON u.user_id = d.user_id "
                                + "WHERE d.doctor_id = :doctorId")
                .setParameter("doctorId", doctorId)
                .getResultList();
        if (rows.isEmpty() || rows.get(0) == null) {
            return Optional.empty();
        }
        return Optional.of(rows.get(0).toString());
    }

    @SuppressWarnings("unchecked")
    public List<AppointmentSummaryDto> findRecentAppointments(Integer patientId) {
        if (patientId == null) {
            return List.of();
        }
        List<Object[]> rows = entityManager.createNativeQuery(
                        "SELECT a.appointment_id, a.doctor_id, u.full_name, a.scheduled_start, a.scheduled_end, "
                                + "a.status, a.findings, a.conclusion, a.suggested_reexam_date "
                                + "FROM [Appointment] a "
                                + "JOIN [Doctor] d ON d.doctor_id = a.doctor_id "
                                + "JOIN [User] u ON u.user_id = d.user_id "
                                + "WHERE a.patient_id = :patientId "
                                + "ORDER BY a.scheduled_start DESC")
                .setParameter("patientId", patientId)
                .getResultList();

        return rows.stream().map(row -> new AppointmentSummaryDto(
                ((Number) row[0]).intValue(),
                ((Number) row[1]).intValue(),
                (String) row[2],
                toLocalDateTime(row[3]),
                toLocalDateTime(row[4]),
                (String) row[5],
                (String) row[6],
                (String) row[7],
                toLocalDate(row[8])
        )).toList();
    }

    /**
     * Temporary audit logger (BR-21). Swap body to auditLogService.record(...) once M1 merges.
     */
    public void recordAudit(Integer actorUserId, String actionType, String targetEntity,
                            Long targetId, String details, String ipAddress) {
        log.info("AUDIT actorUserId={} action={} entity={} targetId={} ip={} details={}",
                actorUserId, actionType, targetEntity, targetId, ipAddress, details);
    }

    private LocalDateTime toLocalDateTime(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof LocalDateTime ldt) {
            return ldt;
        }
        if (value instanceof Timestamp ts) {
            return ts.toLocalDateTime();
        }
        return LocalDateTime.parse(value.toString());
    }

    private LocalDate toLocalDate(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof LocalDate ld) {
            return ld;
        }
        if (value instanceof Date d) {
            return d.toLocalDate();
        }
        return LocalDate.parse(value.toString());
    }
}
