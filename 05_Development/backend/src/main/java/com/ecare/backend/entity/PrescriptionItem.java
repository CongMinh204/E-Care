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
@Table(name = "PrescriptionItem")
public class PrescriptionItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "item_id", nullable = false)
    private Integer id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "prescription_id", nullable = false)
    private Prescription prescription;

    @Size(max = 200)
    @NotNull
    @Nationalized
    @Column(name = "medicine_name", nullable = false, length = 200)
    private String medicineName;

    @Size(max = 100)
    @NotNull
    @Nationalized
    @Column(name = "dosage", nullable = false, length = 100)
    private String dosage;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "unit", nullable = false, length = 30)
    private String unit;

    @NotNull
    @Column(name = "frequency_per_day", nullable = false)
    private Integer frequencyPerDay;

    @Size(max = 200)
    @NotNull
    @Nationalized
    @Column(name = "schedule_times", nullable = false, length = 200)
    private String scheduleTimes;

    @NotNull
    @Column(name = "duration_days", nullable = false)
    private Integer durationDays;

    @Nationalized
    @Lob
    @Column(name = "instructions")
    private String instructions;

}