package com.ecare.backend.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

import java.time.Instant;
import java.time.LocalDate;

@Getter
@Setter
@Entity
public class Appointment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "appointment_id", nullable = false)
    private Integer id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "doctor_id", nullable = false)
    private Doctor doctor;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "scheduled_by")
    private User scheduledBy;

    @NotNull
    @Column(name = "scheduled_start", nullable = false)
    private Instant scheduledStart;

    @NotNull
    @Column(name = "scheduled_end", nullable = false)
    private Instant scheduledEnd;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "status", nullable = false, length = 30)
    private String status;

    @Nationalized
    @Lob
    @Column(name = "findings")
    private String findings;

    @Nationalized
    @Lob
    @Column(name = "conclusion")
    private String conclusion;

    @Nationalized
    @Lob
    @Column(name = "frequency_note")
    private String frequencyNote;

    @Column(name = "suggested_reexam_date")
    private LocalDate suggestedReexamDate;

}