package com.ecare.backend.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

@Getter
@Setter
@Entity
@Table(name = "CaregiverTaskType")
public class CaregiverTaskType {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "caregiver_task_type_id", nullable = false)
    private Integer id;

    @Size(max = 200)
    @NotNull
    @Nationalized
    @Column(name = "task_name", nullable = false, length = 200)
    private String taskName;

    @Nationalized
    @Lob
    @Column(name = "description")
    private String description;

    @NotNull
    @Column(name = "estimated_duration_min", nullable = false)
    private Integer estimatedDurationMin;

    @NotNull
    @Column(name = "is_active", nullable = false)
    private Boolean isActive = false;

}