package com.ecare.backend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "PatientReview", uniqueConstraints =
        @UniqueConstraint(columnNames = {"doctor_id", "review_date", "patient_id"}))
@Getter
@Setter
public class PatientReview {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "review_id")
    private Long reviewId;

    @Column(name = "doctor_id", nullable = false)
    private Integer doctorId;

    @Column(name = "patient_id", nullable = false)
    private Integer patientId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "appointment_id")
    private Appointment appointment;

    @Column(name = "review_date", nullable = false)
    private LocalDate reviewDate;

    @Column(name = "pinned_at", nullable = false)
    private LocalDateTime pinnedAt;

    @Nationalized
    @Column(name = "note", length = 350)
    private String note;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;
}
