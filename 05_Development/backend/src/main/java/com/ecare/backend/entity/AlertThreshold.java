package com.ecare.backend.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "AlertThreshold")
public class AlertThreshold {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "threshold_id", nullable = false)
    private Integer id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_id")
    private Patient patient;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "vital_type", nullable = false, length = 30)
    private String vitalType;

    @NotNull
    @Column(name = "normal_min", nullable = false, precision = 6, scale = 2)
    private BigDecimal normalMin;

    @NotNull
    @Column(name = "normal_max", nullable = false, precision = 6, scale = 2)
    private BigDecimal normalMax;

    @NotNull
    @Column(name = "danger_low", nullable = false, precision = 6, scale = 2)
    private BigDecimal dangerLow;

    @NotNull
    @Column(name = "danger_high", nullable = false, precision = 6, scale = 2)
    private BigDecimal dangerHigh;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "unit", nullable = false, length = 30)
    private String unit;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by")
    private User updatedBy;

}