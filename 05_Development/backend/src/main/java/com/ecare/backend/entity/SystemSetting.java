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
@Table(name = "SystemSetting")
public class SystemSetting {
    @Id
    @Size(max = 100)
    @Nationalized
    @Column(name = "setting_key", nullable = false, length = 100)
    private String settingKey;

    @Size(max = 500)
    @NotNull
    @Nationalized
    @Column(name = "setting_value", nullable = false, length = 500)
    private String settingValue;

    @Size(max = 30)
    @NotNull
    @Nationalized
    @Column(name = "value_type", nullable = false, length = 30)
    private String valueType;

    @Nationalized
    @Lob
    @Column(name = "description")
    private String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by")
    private User updatedBy;

}