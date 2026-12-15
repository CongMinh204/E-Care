package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.catalog.CaregiverTaskTypeResponse;
import com.ecare.backend.dto.catalog.CreateCaregiverTaskTypeRequest;
import com.ecare.backend.dto.catalog.UpdateCaregiverTaskTypeRequest;
import com.ecare.backend.service.CaregiverTaskTypeService;
import com.ecare.backend.service.CurrentActor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff caregiver service catalog management (UC-54, ST_DMDichVu). */
@RestController
@RequestMapping("/api/v1/staff/caregiver-task-types")
@RequiredArgsConstructor
public class StaffCaregiverTaskTypeController {

    private final CaregiverTaskTypeService caregiverTaskTypeService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<CaregiverTaskTypeResponse>>> listAll(
            @RequestParam(required = false) String search) {
        List<CaregiverTaskTypeResponse> items = caregiverTaskTypeService.listAllForStaff(search);
        return ResponseEntity.ok(ApiResponse.<List<CaregiverTaskTypeResponse>>builder()
                .success(true)
                .message("Request successful")
                .payload(items)
                .build());
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CaregiverTaskTypeResponse>> create(
            @Valid @RequestBody CreateCaregiverTaskTypeRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskTypeResponse created = caregiverTaskTypeService.create(request, actor);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<CaregiverTaskTypeResponse>builder()
                        .success(true)
                        .message("Caregiver task type created")
                        .payload(created)
                        .build());
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<CaregiverTaskTypeResponse>> update(
            @PathVariable Integer id,
            @Valid @RequestBody UpdateCaregiverTaskTypeRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        CaregiverTaskTypeResponse updated = caregiverTaskTypeService.update(id, request, actor);
        return ResponseEntity.ok(ApiResponse.<CaregiverTaskTypeResponse>builder()
                .success(true)
                .message("Caregiver task type updated")
                .payload(updated)
                .build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        caregiverTaskTypeService.delete(id, actor);
        return ResponseEntity.ok(ApiResponse.<Void>builder()
                .success(true)
                .message("Caregiver task type deleted")
                .build());
    }
}
