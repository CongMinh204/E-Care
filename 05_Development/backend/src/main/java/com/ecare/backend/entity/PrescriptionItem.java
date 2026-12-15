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
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Nationalized;

@Entity
@Table(name = "`PrescriptionItem`")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PrescriptionItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "item_id")
    private Integer itemId;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "prescription_id", nullable = false)
    private Prescription prescription;

    @Column(name = "medicine_id")
    private Integer medicineId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "medicine_id", insertable = false, updatable = false)
    private Medicine medicine;

    public String getViName() {
        return medicine == null ? null : medicine.getViName();
    }

    @Builder.Default
    @Column(name = "is_current", nullable = false)
    private boolean current = true;

    @NotNull
    @Size(max = 200)
    @Nationalized
    @Column(name = "medicine_name", nullable = false, length = 200)
    private String medicineName;

    @NotNull
    @Size(max = 100)
    @Nationalized
    @Column(name = "dosage", nullable = false, length = 100)
    private String dosage;

    @NotNull
    @Size(max = 30)
    @Nationalized
    @Column(name = "unit", nullable = false, length = 30)
    private String unit;

    @NotNull
    @Column(name = "frequency_per_day", nullable = false)
    private Integer frequencyPerDay;

    @NotNull
    @Size(max = 200)
    @Nationalized
    @Column(name = "schedule_times", nullable = false, length = 200)
    private String scheduleTimes;

    @NotNull
    @Column(name = "duration_days", nullable = false)
    private Integer durationDays;

    @Nationalized
    @Column(name = "instructions", columnDefinition = "nvarchar(max)")
    private String instructions;
}
