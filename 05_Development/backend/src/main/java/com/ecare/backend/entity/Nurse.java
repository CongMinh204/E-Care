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
@Table(name = "Nurse")
public class Nurse {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "nurse_id", nullable = false)
    private Integer id;

    @NotNull
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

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

    @Size(max = 100)
    @NotNull
    @Nationalized
    @Column(name = "specialty", nullable = false, length = 100)
    private String specialty;

    @NotNull
    @Column(name = "years_of_experience", nullable = false)
    private Integer yearsOfExperience;

}