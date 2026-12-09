package com.ecare.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

@Entity
@Table(name = "`Doctor`")
@Getter
@Setter
@NoArgsConstructor
public class Doctor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "doctor_id")
    private Integer doctorId;

    @NotNull
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    @NotNull
    @Size(max = 100)
    @Nationalized
    @Column(name = "specialty", nullable = false, length = 100)
    private String specialty;

    @NotNull
    @Size(max = 50)
    @Nationalized
    @Column(name = "license_number", nullable = false, unique = true, length = 50)
    private String licenseNumber;

    @NotNull
    @Size(max = 200)
    @Nationalized
    @Column(name = "qualification", nullable = false, length = 200)
    private String qualification;

    @NotNull
    @Column(name = "years_of_experience", nullable = false)
    private Integer yearsOfExperience;

    @NotNull
    @Size(max = 50)
    @Nationalized
    @Column(name = "room", nullable = false, length = 50)
    private String room;

    @Nationalized
    @Column(name = "bio", columnDefinition = "nvarchar(max)")
    private String bio;
}
