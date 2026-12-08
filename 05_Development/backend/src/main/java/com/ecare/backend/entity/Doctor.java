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
@Table(name = "Doctor")
public class Doctor {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "doctor_id", nullable = false)
    private Integer id;

    @NotNull
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Size(max = 100)
    @NotNull
    @Nationalized
    @Column(name = "specialty", nullable = false, length = 100)
    private String specialty;

    @Size(max = 50)
    @NotNull
    @Nationalized
    @Column(name = "license_number", nullable = false, length = 50)
    private String licenseNumber;

    @Size(max = 200)
    @NotNull
    @Nationalized
    @Column(name = "qualification", nullable = false, length = 200)
    private String qualification;

    @NotNull
    @Column(name = "years_of_experience", nullable = false)
    private Integer yearsOfExperience;

    @Size(max = 50)
    @NotNull
    @Nationalized
    @Column(name = "room", nullable = false, length = 50)
    private String room;

    @Nationalized
    @Lob
    @Column(name = "bio")
    private String bio;

}