package com.ecare.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

import java.time.LocalDate;

@Entity
@Table(name = "`Patient`")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Patient {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "patient_id")
    private Integer patientId;

    @NotNull
    @Column(name = "user_id", nullable = false, unique = true)
    private Integer userId;

    @Column(name = "responsible_doctor_id")
    private Integer responsibleDoctorId;

    @NotNull
    @Size(max = 30)
    @Nationalized
    @Column(name = "patient_code", nullable = false, unique = true, length = 30)
    private String patientCode;

    // Assigned explicitly so a stale profile save cannot overwrite the room.
    @Size(max = 64)
    @Nationalized
    @Column(name = "video_room_name", length = 64, updatable = false)
    private String videoRoomName;

    @NotNull
    @Column(name = "date_of_birth", nullable = false)
    private LocalDate dateOfBirth;

    @NotNull
    @Size(max = 30)
    @Nationalized
    @Column(name = "gender", nullable = false, length = 30)
    private String gender;

    @Size(max = 255)
    @Nationalized
    @Column(name = "address", length = 255)
    private String address;

    @Size(max = 255)
    @Nationalized
    @Column(name = "emergency_contact", length = 255)
    private String emergencyContact;

    @Nationalized
    @Column(name = "health_background", columnDefinition = "nvarchar(max)")
    private String healthBackground;

    @NotNull
    @Size(max = 30)
    @Nationalized
    @Column(name = "status", nullable = false, length = 30)
    private String status;
}
