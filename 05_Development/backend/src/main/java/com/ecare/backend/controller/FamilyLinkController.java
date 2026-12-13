package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.familylink.CreateFamilyLinkRequest;
import com.ecare.backend.dto.familylink.FamilyLinkGroupResponse;
import com.ecare.backend.dto.familylink.FamilyLinkItemResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.FamilyLinkService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Family link endpoints for Elderly and Family Member (UC-09, UC-11, BR-02). */
@RestController
@RequestMapping("/api/v1/family-links")
@RequiredArgsConstructor
public class FamilyLinkController {

    private final FamilyLinkService familyLinkService;

    @GetMapping
    public ResponseEntity<ApiResponse<FamilyLinkGroupResponse>> list(HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        FamilyLinkGroupResponse payload = familyLinkService.listForActor(actor);
        return ResponseEntity.ok(ApiResponse.<FamilyLinkGroupResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());
    }

    @PostMapping("/requests")
    public ResponseEntity<ApiResponse<FamilyLinkItemResponse>> sendRequest(
            @Valid @RequestBody CreateFamilyLinkRequest request,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        FamilyLinkItemResponse created = familyLinkService.sendRequest(request, actor);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<FamilyLinkItemResponse>builder()
                        .success(true)
                        .message("Family link request sent")
                        .payload(created)
                        .build());
    }

    @PostMapping("/{id}/accept")
    public ResponseEntity<ApiResponse<FamilyLinkItemResponse>> accept(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        FamilyLinkItemResponse accepted = familyLinkService.accept(id, actor);
        return ResponseEntity.ok(ApiResponse.<FamilyLinkItemResponse>builder()
                .success(true)
                .message("Family link accepted")
                .payload(accepted)
                .build());
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<ApiResponse<Void>> reject(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        familyLinkService.reject(id, actor);
        return ResponseEntity.ok(ApiResponse.<Void>builder()
                .success(true)
                .message("Family link rejected")
                .build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> remove(
            @PathVariable Integer id,
            HttpServletRequest httpRequest) {
        CurrentActor actor = CurrentActor.fromRequest(httpRequest);
        familyLinkService.remove(id, actor);
        return ResponseEntity.ok(ApiResponse.<Void>builder()
                .success(true)
                .message("Family link removed")
                .build());
    }
}
