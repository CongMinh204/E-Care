package com.ecare.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "`Appointment`")
@Getter
@Setter
@NoArgsConstructor
public class Appointment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "appointment_id")
    private Integer appointmentId;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "doctor_id", nullable = false)
    private Doctor doctor;

    @Column(name = "scheduled_by")
    private Integer scheduledBy;

    @NotNull
    @Column(name = "scheduled_start", nullable = false)
    private LocalDateTime scheduledStart;

    @NotNull
    @Column(name = "scheduled_end", nullable = false)
    private LocalDateTime scheduledEnd;

    // Reason for the visit written when booking (V7 migration); optional.
    @Size(max = 500)
    @Nationalized
    @Column(name = "reason", length = 500)
    private String reason;

    // Set by UC-65 Check In Patient (V3 migration); null until check-in.
    @Column(name = "check_in_time")
    private LocalDateTime checkInTime;

    // Number in the doctor's queue of the day, given at check-in (V8 migration).
    @Column(name = "queue_number")
    private Integer queueNumber;

    // When the doctor called the patient in (V8); null while the patient waits.
    @Column(name = "exam_started_at")
    private LocalDateTime examStartedAt;

    @NotNull
    @Size(max = 30)
    @Nationalized
    @Column(name = "status", nullable = false, length = 30)
    private String status;

    // Exam note (V8): symptoms and history, clinical findings, diagnosis, conclusion/plan, advice.
    @Nationalized
    @Column(name = "symptoms", columnDefinition = "nvarchar(max)")
    private String symptoms;

    @Nationalized
    @Column(name = "findings", columnDefinition = "nvarchar(max)")
    private String findings;

    @Size(max = 1000)
    @Nationalized
    @Column(name = "diagnosis", length = 1000)
    private String diagnosis;

    @Nationalized
    @Column(name = "advice", columnDefinition = "nvarchar(max)")
    private String advice;

    @Nationalized
    @Column(name = "conclusion", columnDefinition = "nvarchar(max)")
    private String conclusion;

    @Nationalized
    @Column(name = "frequency_note", columnDefinition = "nvarchar(max)")
    private String frequencyNote;

    @Column(name = "suggested_reexam_date")
    private LocalDate suggestedReexamDate;
}
