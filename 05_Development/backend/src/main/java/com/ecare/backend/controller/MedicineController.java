package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.catalog.MedicineOption;
import com.ecare.backend.service.MedicineService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Active medicine catalog (Circular 26/2025/TT-BYT INN + brand + Vietnamese name), for logged-in users. */
@RestController
@RequestMapping("/api/v1/medicines")
@RequiredArgsConstructor
public class MedicineController {

    private final MedicineService medicineService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<MedicineOption>>> listActive(
            @RequestParam(name = "q", required = false) String query
    ) {
        List<MedicineOption> medicines = medicineService.listActive(query);
        return ResponseEntity.ok(ApiResponse.<List<MedicineOption>>builder()
                .success(true)
                .message("Request successful")
                .payload(medicines)
                .build());
    }
}
