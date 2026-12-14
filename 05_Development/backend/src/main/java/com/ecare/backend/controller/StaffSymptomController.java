package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.catalog.SymptomCatalogRequest;
import com.ecare.backend.dto.catalog.SymptomCatalogResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.SymptomCatalogService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff symptom catalog management (UC-53, ST_DMTrieuChung). */
@RestController
@RequestMapping("/api/v1/staff/symptoms")
@RequiredArgsConstructor
public class StaffSymptomController {

    private final SymptomCatalogService symptomCatalogService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<SymptomCatalogResponse>>> list(
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(ApiResponse.<List<SymptomCatalogResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(symptomCatalogService.list(search))
                .build());
    }

    @PostMapping
    public ResponseEntity<ApiResponse<SymptomCatalogResponse>> create(
            @Valid @RequestBody SymptomCatalogRequest request, HttpServletRequest httpRequest) {
        SymptomCatalogResponse created =
                symptomCatalogService.create(request, CurrentActor.fromRequest(httpRequest));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<SymptomCatalogResponse>builder()
                        .success(true)
                        .message("Symptom created")
                        .payload(created)
                        .build());
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<SymptomCatalogResponse>> update(
            @PathVariable Integer id,
            @Valid @RequestBody SymptomCatalogRequest request,
            HttpServletRequest httpRequest) {
        SymptomCatalogResponse updated =
                symptomCatalogService.update(id, request, CurrentActor.fromRequest(httpRequest));
        return ResponseEntity.ok(ApiResponse.<SymptomCatalogResponse>builder()
                .success(true)
                .message("Symptom updated")
                .payload(updated)
                .build());
    }
}
