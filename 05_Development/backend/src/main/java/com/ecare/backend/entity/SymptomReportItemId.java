package com.ecare.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.Hibernate;

import java.io.Serializable;
import java.util.Objects;

@Getter
@Setter
@Embeddable
public class SymptomReportItemId implements Serializable {
    private static final long serialVersionUID = -2403527606685193831L;
    @NotNull
    @Column(name = "report_id", nullable = false)
    private Integer reportId;

    @NotNull
    @Column(name = "symptom_id", nullable = false)
    private Integer symptomId;

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClass(this) != Hibernate.getClass(o)) return false;
        SymptomReportItemId entity = (SymptomReportItemId) o;
        return Objects.equals(this.reportId, entity.reportId) &&
                Objects.equals(this.symptomId, entity.symptomId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(reportId, symptomId);
    }

}