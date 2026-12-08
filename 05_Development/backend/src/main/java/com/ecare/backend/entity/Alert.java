package com.ecare.backend.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

import java.time.LocalDateTime;

@Getter
@Setter
@Entity
@Table(name = "Alert")
public class Alert {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "alert_id", nullable = false)
    private Long id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "alert_type", nullable = false, length = 30)
    private String alertType;

    @Size(max = 30)
    @Nationalized
    @Column(name = "vital_type", length = 30)
    private String vitalType;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "severity", nullable = false, length = 30)
    private String severity;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "state", nullable = false, length = 30)
    private String state;

    @Size(max = 200)
    @NotNull
    @Nationalized
    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Nationalized
    @Lob
    @Column(name = "message")
    private String message;

    @NotNull
    @Column(name = "occurrence_count", nullable = false)
    private Integer occurrenceCount;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reading_id")
    private VitalReading reading;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "fall_event_id")
    private FallEvent fallEvent;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "symptom_report_id")
    private SymptomReport symptomReport;

    @NotNull
    @Column(name = "triggered_at", nullable = false)
    private LocalDateTime triggeredAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "acknowledged_by")
    private User acknowledgedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "resolved_by")
    private User resolvedBy;

    @Nationalized
    @Lob
    @Column(name = "resolution_note")
    private String resolutionNote;

}