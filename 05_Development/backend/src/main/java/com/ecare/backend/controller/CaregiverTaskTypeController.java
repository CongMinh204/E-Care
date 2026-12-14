package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.catalog.CaregiverTaskTypeOption;
import com.ecare.backend.dto.catalog.CaregiverTaskTypeResponse;
import com.ecare.backend.service.CaregiverTaskTypeService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Active caregiver services of the catalog (UC-54), for any logged-in user (doctor's proposal, task requests). */
@RestController
@RequestMapping("/api/v1/caregiver-task-types")
@RequiredArgsConstructor
public class CaregiverTaskTypeController {

    private final CaregiverTaskTypeService caregiverTaskTypeService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<CaregiverTaskTypeOption>>> listActive() {
        List<CaregiverTaskTypeOption> types = caregiverTaskTypeService.listActive();
        return ResponseEntity.ok(ApiResponse.<List<CaregiverTaskTypeOption>>builder()
                .success(true)
                .message("Request successful")
                .payload(types)
                .build());
    }

    @GetMapping("/active")
    public ResponseEntity<ApiResponse<List<CaregiverTaskTypeResponse>>> listActiveDetailed() {
        List<CaregiverTaskTypeResponse> types = caregiverTaskTypeService.listActiveDetailed();
        return ResponseEntity.ok(ApiResponse.<List<CaregiverTaskTypeResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(types)
                .build());
    }
}
