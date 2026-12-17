package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.device.AssignDeviceRequest;
import com.ecare.backend.dto.device.CreateDeviceRequest;
import com.ecare.backend.dto.device.DeviceResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.StaffDeviceService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Watches of the center and the patient each one is assigned to (UC-35, ST_ThietBi). */
@RestController
@RequestMapping("/api/v1/staff/devices")
@RequiredArgsConstructor
public class StaffDeviceController {
    private final StaffDeviceService deviceService;

    /** GET /api/v1/staff/devices: every watch with its patient and latest reading time. */
    @GetMapping
    public ResponseEntity<ApiResponse<List<DeviceResponse>>> list() {
        return ok(deviceService.list());
    }

    /** POST /api/v1/staff/devices: registers a watch, optionally assigned at once. */
    @PostMapping
    public ResponseEntity<ApiResponse<DeviceResponse>> create(@Valid @RequestBody CreateDeviceRequest request,
                                                              HttpServletRequest http) {
        return ok(deviceService.create(CurrentActor.fromRequest(http), request));
    }

    /** PUT /api/v1/staff/devices/{deviceId}/patient: assigns the watch, or takes it back when patientId is null. */
    @PutMapping("/{deviceId}/patient")
    public ResponseEntity<ApiResponse<DeviceResponse>> assign(@PathVariable Integer deviceId,
                                                              @RequestBody AssignDeviceRequest request,
                                                              HttpServletRequest http) {
        return ok(deviceService.assign(CurrentActor.fromRequest(http), deviceId, request));
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T payload) {
        return ResponseEntity.ok(ApiResponse.<T>builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());
    }
}
