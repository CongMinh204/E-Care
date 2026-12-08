package com.ecare.backend.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

import java.time.LocalDate;

@Getter
@Setter
@Entity
@Table(name = "Patient")
public class Patient {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "patient_id", nullable = false)
    private Integer id;

    @NotNull
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "responsible_doctor_id")
    private Doctor responsibleDoctor;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "patient_code", nullable = false, length = 30)
    private String patientCode;

    @NotNull
    @Column(name = "date_of_birth", nullable = false)
    private LocalDate dateOfBirth;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "gender", nullable = false, length = 30)
    private String gender;

    @Size(max = 255)
    @Nationalized
    @Column(name = "address")
    private String address;

    @Size(max = 255)
    @Nationalized
    @Column(name = "emergency_contact")
    private String emergencyContact;

    @Nationalized
    @Lob
    @Column(name = "health_background")
    private String healthBackground;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "status", nullable = false, length = 30)
    private String status;

}