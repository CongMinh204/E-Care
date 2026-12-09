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
@Table(name = "FallEvent")
public class FallEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fall_event_id", nullable = false)
    private Integer id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "device_id", nullable = false)
    private Device device;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "event_type", nullable = false, length = 30)
    private String eventType;

    @NotNull
    @Column(name = "detected_at", nullable = false)
    private LocalDateTime detectedAt;

    @NotNull
    @Column(name = "confirm_deadline_at", nullable = false)
    private LocalDateTime confirmDeadlineAt;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "confirmation_status", nullable = false, length = 30)
    private String confirmationStatus;

    @Column(name = "confirmed_at")
    private LocalDateTime confirmedAt;

}