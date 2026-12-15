package com.ecare.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "Medicine")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Medicine {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "medicine_id")
    private Integer medicineId;

    @Column(name = "inn_name", nullable = false, length = 200)
    private String innName;

    @Column(name = "brand_name", length = 200)
    private String brandName;

    @Column(name = "vi_name", length = 200)
    private String viName;

    @Column(name = "strength", nullable = false, length = 100)
    private String strength;

    @Column(name = "default_unit", nullable = false, length = 30)
    private String defaultUnit;

    @Column(name = "route", nullable = false, length = 50)
    private String route;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive;
}
