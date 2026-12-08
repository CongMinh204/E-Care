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
@Table(name = "NursingCareOrder")
public class NursingCareOrder {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "nursing_care_order_id", nullable = false)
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
    @JoinColumn(name = "assigned_nurse_id")
    private Nurse assignedNurse;

    @Size(max = 200)
    @NotNull
    @Nationalized
    @Column(name = "order_title", nullable = false, length = 200)
    private String orderTitle;

    @Size(max = 50)
    @NotNull
    @Nationalized
    @Column(name = "order_type", nullable = false, length = 50)
    private String orderType;

    @Nationalized
    @Lob
    @Column(name = "instructions")
    private String instructions;

    @NotNull
    @Column(name = "scheduled_start", nullable = false)
    private LocalDateTime scheduledStart;

    @NotNull
    @Column(name = "scheduled_end", nullable = false)
    private LocalDateTime scheduledEnd;

    @NotNull
    @Column(name = "requires_vitals", nullable = false)
    private Boolean requiresVitals = false;

    @NotNull
    @Column(name = "requires_med_admin", nullable = false)
    private Boolean requiresMedAdmin = false;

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
    @Column(name = "result_notes")
    private String resultNotes;

    @Nationalized
    @Lob
    @Column(name = "medication_admin_record")
    private String medicationAdminRecord;

}