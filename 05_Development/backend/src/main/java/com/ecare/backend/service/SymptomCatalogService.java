package com.ecare.backend.service;

import com.ecare.backend.dto.catalog.SymptomCatalogRequest;
import com.ecare.backend.dto.catalog.SymptomCatalogResponse;
import com.ecare.backend.entity.Symptom;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.SymptomRepository;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Symptom catalog (UC-53). Symptoms are never deleted: reports refer to them, so Staff deactivate. */
@Service
@RequiredArgsConstructor
public class SymptomCatalogService {

    private final SymptomRepository symptomRepository;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public List<SymptomCatalogResponse> list(String search) {
        String keyword = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        return symptomRepository.findAllByOrderByIdAsc().stream()
                .map(SymptomCatalogResponse::from)
                .filter(s -> keyword.isEmpty()
                        || s.name().toLowerCase(Locale.ROOT).contains(keyword)
                        || s.code().toLowerCase(Locale.ROOT).contains(keyword))
                .toList();
    }

    /** Active symptoms only, for the elderly user's symptom report (UC-44). */
    @Transactional(readOnly = true)
    public List<SymptomCatalogResponse> listActive() {
        return symptomRepository.findAllByOrderByIdAsc().stream()
                .map(SymptomCatalogResponse::from)
                .filter(SymptomCatalogResponse::isActive)
                .toList();
    }

    @Transactional
    public SymptomCatalogResponse create(SymptomCatalogRequest request, CurrentActor actor) {
        String name = cleanName(request.name());
        checkDuplicate(name, null);

        Symptom symptom = new Symptom();
        symptom.setSymptomName(name);
        symptom.setIsDangerous(request.isDangerous());
        symptom.setIsActive(true);
        Symptom saved = symptomRepository.save(symptom);

        audit(actor, saved, "Created symptom: " + saved.getSymptomName());
        return SymptomCatalogResponse.from(saved);
    }

    @Transactional
    public SymptomCatalogResponse update(Integer id, SymptomCatalogRequest request, CurrentActor actor) {
        Symptom symptom = symptomRepository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.SYMPTOM_NOT_FOUND));
        String name = cleanName(request.name());
        checkDuplicate(name, id);

        symptom.setSymptomName(name);
        symptom.setIsDangerous(request.isDangerous());
        symptom.setIsActive(request.isActive());
        Symptom saved = symptomRepository.save(symptom);

        audit(actor, saved, "Updated symptom: " + saved.getSymptomName()
                + " (dangerous=" + saved.getIsDangerous() + ", active=" + saved.getIsActive() + ")");
        return SymptomCatalogResponse.from(saved);
    }

    private void checkDuplicate(String name, Integer excludeId) {
        boolean duplicated = symptomRepository.findAllByOrderByIdAsc().stream()
                .filter(s -> !Objects.equals(s.getId(), excludeId))
                .anyMatch(s -> cleanName(s.getSymptomName()).equalsIgnoreCase(name));
        if (duplicated) {
            throw new ApiException(ErrorCode.DUPLICATE_SYMPTOM);
        }
    }

    private void audit(CurrentActor actor, Symptom symptom, String details) {
        auditLogService.record(
                actor.userId(),
                "MANAGE_SYMPTOM_CATALOG",
                "Symptom",
                symptom.getId().longValue(),
                details,
                actor.ipAddress());
    }

    private static String cleanName(String value) {
        return value == null ? "" : value.trim().replaceAll("\\s+", " ");
    }
}
