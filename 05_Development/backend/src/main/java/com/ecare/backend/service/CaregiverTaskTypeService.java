package com.ecare.backend.service;

import com.ecare.backend.dto.catalog.CaregiverTaskTypeOption;
import com.ecare.backend.repository.CaregiverTaskTypeRepository;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Caregiver service catalog (UC-54), read side. */
@Service
@RequiredArgsConstructor
public class CaregiverTaskTypeService {

    private final CaregiverTaskTypeRepository caregiverTaskTypeRepository;

    /** Active services by name. */
    @Transactional(readOnly = true)
    public List<CaregiverTaskTypeOption> listActive() {
        return caregiverTaskTypeRepository.findByIsActiveTrueOrderByTaskNameAsc().stream()
                .map(t -> new CaregiverTaskTypeOption(t.getId(), t.getTaskName()))
                .toList();
    }
}
