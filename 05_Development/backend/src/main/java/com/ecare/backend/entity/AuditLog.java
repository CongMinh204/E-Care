package com.ecare.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** One entry of the system audit log (table AuditLog). The actor is empty only for a failed login with an unknown account. */
@Entity
@Table(name = "AuditLog")
@Getter
@Setter
@NoArgsConstructor
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "log_id")
    private Long logId;

    @Column(name = "actor_user_id")
    private Integer actorUserId;

    @Column(name = "action_type", nullable = false, length = 50)
    private String actionType;

    @Column(name = "target_entity", nullable = false, length = 100)
    private String targetEntity;

    @Column(name = "target_id")
    private Long targetId;

    @Column(name = "details")
    private String details;

    @Column(name = "ip_address", length = 45)
    private String ipAddress;

    /** What was typed as phone/email when the actor is unknown (masked). */
    @Column(name = "attempted_identifier", length = 100)
    private String attemptedIdentifier;

    /** The patient whose data the entry touches, when there is one. */
    @Column(name = "patient_id")
    private Integer patientId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
