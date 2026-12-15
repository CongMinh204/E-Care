package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.catalog.SymptomCatalogRequest;
import com.ecare.backend.dto.catalog.SymptomCatalogResponse;
import com.ecare.backend.entity.Symptom;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.SymptomRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class SymptomCatalogServiceTest {

    @Mock SymptomRepository symptomRepository;
    @Mock AuditLogService auditLogService;
    @InjectMocks SymptomCatalogService service;

    private final CurrentActor actor = new CurrentActor(1, "Staff", "127.0.0.1");

    private static Symptom symptom(int id, String name, boolean dangerous, boolean active) {
        Symptom s = new Symptom();
        s.setId(id);
        s.setSymptomName(name);
        s.setIsDangerous(dangerous);
        s.setIsActive(active);
        return s;
    }

    @Test
    void listBuildsCodeAndFiltersByName() {
        when(symptomRepository.findAllByOrderByIdAsc())
                .thenReturn(List.of(symptom(1, "Đau ngực", true, true), symptom(2, "Sốt", false, true)));

        List<SymptomCatalogResponse> all = service.list(null);
        List<SymptomCatalogResponse> found = service.list("sốt");

        assertThat(all).hasSize(2);
        assertThat(all.get(0).code()).isEqualTo("TC01");
        assertThat(found).extracting(SymptomCatalogResponse::name).containsExactly("Sốt");
    }

    @Test
    void listActiveSkipsInactiveSymptoms() {
        when(symptomRepository.findAllByOrderByIdAsc())
                .thenReturn(List.of(symptom(1, "Đau ngực", true, true), symptom(2, "Sốt", false, false)));

        assertThat(service.listActive()).extracting(SymptomCatalogResponse::name).containsExactly("Đau ngực");
    }

    @Test
    void createSavesActiveSymptomAndAudits() {
        when(symptomRepository.findAllByOrderByIdAsc()).thenReturn(List.of());
        when(symptomRepository.save(any(Symptom.class))).thenAnswer(inv -> {
            Symptom s = inv.getArgument(0);
            s.setId(9);
            return s;
        });

        SymptomCatalogResponse created =
                service.create(new SymptomCatalogRequest("  Ho   khan ", true, false), actor);

        assertThat(created.name()).isEqualTo("Ho khan");
        assertThat(created.isDangerous()).isTrue();
        assertThat(created.isActive()).isTrue();
        verify(auditLogService).record(1, "MANAGE_SYMPTOM_CATALOG", "Symptom", 9L,
                "Created symptom: Ho khan", "127.0.0.1");
    }

    @Test
    void createRejectsDuplicateName() {
        when(symptomRepository.findAllByOrderByIdAsc())
                .thenReturn(List.of(symptom(1, "Sốt", false, true)));

        assertThatThrownBy(() -> service.create(new SymptomCatalogRequest("sốt", false, true), actor))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.DUPLICATE_SYMPTOM));
        verify(symptomRepository, never()).save(any());
    }

    @Test
    void updateCanDeactivateAndKeepsOwnName() {
        Symptom existing = symptom(2, "Sốt", false, true);
        when(symptomRepository.findById(2)).thenReturn(Optional.of(existing));
        when(symptomRepository.findAllByOrderByIdAsc()).thenReturn(List.of(existing));
        when(symptomRepository.save(any(Symptom.class))).thenAnswer(inv -> inv.getArgument(0));

        SymptomCatalogResponse updated =
                service.update(2, new SymptomCatalogRequest("Sốt", true, false), actor);

        assertThat(updated.isActive()).isFalse();
        assertThat(updated.isDangerous()).isTrue();
    }

    @Test
    void updateUnknownIdFails() {
        when(symptomRepository.findById(99)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.update(99, new SymptomCatalogRequest("A", false, true), actor))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.SYMPTOM_NOT_FOUND));
    }
}
