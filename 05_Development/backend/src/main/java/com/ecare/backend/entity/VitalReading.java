package com.ecare.backend.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@Entity
@Table(name = "VitalReading")
public class VitalReading {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "reading_id", nullable = false)
    private Long id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "device_id")
    private Device device;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "nursing_care_order_id")
    private NursingCareOrder nursingCareOrder;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recorded_by")
    private User recordedBy;

    @Column(name = "heart_rate")
    private Integer heartRate;

    @Column(name = "spo2", precision = 5, scale = 2)
    private BigDecimal spo2;

    @Column(name = "systolic_bp")
    private Integer systolicBp;

    @Column(name = "diastolic_bp")
    private Integer diastolicBp;

    @Column(name = "temperature", precision = 4, scale = 2)
    private BigDecimal temperature;

    // The visit the reading was measured at by the doctor (V8); null for watch readings.
    @Column(name = "appointment_id")
    private Integer appointmentId;

    @NotNull
    @Column(name = "is_simulated", nullable = false)
    private Boolean isSimulated = false;

    @NotNull
    @Column(name = "measured_at", nullable = false)
    private LocalDateTime measuredAt;

}
