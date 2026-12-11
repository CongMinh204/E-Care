package com.ecare.backend.service;

import com.ecare.backend.dto.catalog.MedicineOption;
import com.ecare.backend.entity.Medicine;
import com.ecare.backend.repository.MedicineRepository;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class MedicineService {

    private final MedicineRepository medicineRepository;

    @Transactional(readOnly = true)
    public List<MedicineOption> listActive(String keyword) {
        String q = keyword == null ? "" : keyword.trim().toLowerCase();
        return medicineRepository.findByIsActiveTrueOrderByInnNameAsc().stream()
                .filter(m -> q.isEmpty() || matches(m, q))
                .map(medicine -> this.toOption(medicine))
                .toList();
    }

    private boolean matches(Medicine m, String q) {
        return contains(m.getInnName(), q)
                || contains(m.getBrandName(), q)
                || contains(m.getViName(), q)
                || contains(m.getStrength(), q);
    }

    private boolean contains(String value, String q) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(q);
    }

    private MedicineOption toOption(Medicine m) {
        String displayName = (m.getBrandName() != null && !m.getBrandName().isBlank())
                ? m.getInnName() + " (" + m.getBrandName() + ") " + m.getStrength()
                : m.getInnName() + " " + m.getStrength();
        return new MedicineOption(
                m.getMedicineId(),
                m.getInnName(),
                m.getBrandName(),
                m.getViName(),
                m.getStrength(),
                m.getDefaultUnit(),
                m.getRoute(),
                displayName
        );
    }
}
