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
@Table(name = "CaregiverTask")
public class CaregiverTask {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "caregiver_task_id", nullable = false)
    private Integer id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "caregiver_task_type_id", nullable = false)
    private CaregiverTaskType caregiverTaskType;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requested_by", nullable = false)
    private User requestedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_caregiver_id")
    private Caregiver assignedCaregiver;

    @NotNull
    @Column(name = "preferred_start", nullable = false)
    private LocalDateTime preferredStart;

    @NotNull
    @Column(name = "preferred_end", nullable = false)
    private LocalDateTime preferredEnd;

    @Nationalized
    @Lob
    @Column(name = "request_note")
    private String requestNote;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "status", nullable = false, length = 30)
    private String status;

    @Column(name = "check_in_time")
    private LocalDateTime checkInTime;

    @Column(name = "check_out_time")
    private LocalDateTime checkOutTime;

    @Nationalized
    @Lob
    @Column(name = "task_result")
    private String taskResult;

    @Nationalized
    @Lob
    @Column(name = "observations")
    private String observations;

    @Nationalized
    @Lob
    @Column(name = "optional_measurements")
    private String optionalMeasurements;

}