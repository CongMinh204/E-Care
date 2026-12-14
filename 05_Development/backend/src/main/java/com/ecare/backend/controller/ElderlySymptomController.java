package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.catalog.SymptomCatalogResponse;
import com.ecare.backend.service.SymptomCatalogService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Symptom list the elderly user picks from when reporting a symptom (UC-44). */
@RestController
@RequestMapping("/api/v1/elderly/symptoms")
@RequiredArgsConstructor
public class ElderlySymptomController {

    private final SymptomCatalogService symptomCatalogService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<SymptomCatalogResponse>>> listActive() {
        return ResponseEntity.ok(ApiResponse.<List<SymptomCatalogResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(symptomCatalogService.listActive())
                .build());
    }
}
