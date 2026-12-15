package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.call.VideoInvitationResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.VideoCallService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class VideoCallController {
    private final VideoCallService service;

    @PostMapping("/doctor/patients/{patientId}/video-calls")
    public ResponseEntity<ApiResponse<VideoInvitationResponse>> start(@PathVariable Integer patientId, HttpServletRequest request) {
        var invitation = service.start(CurrentActor.fromRequest(request), patientId);
        return ResponseEntity.status(201).body(ApiResponse.<VideoInvitationResponse>builder()
                .success(true).message("Video invitation created").payload(invitation).build());
    }

    @GetMapping("/video-calls/incoming")
    public ResponseEntity<ApiResponse<VideoInvitationResponse>> incoming(HttpServletRequest request) {
        var invitation = service.incoming(CurrentActor.fromRequest(request));
        return ResponseEntity.ok(ApiResponse.<VideoInvitationResponse>builder()
                .success(true).message("Pending video invitation retrieved").payload(invitation).build());
    }

    @GetMapping("/video-calls/{id}")
    public ResponseEntity<ApiResponse<VideoInvitationResponse>> get(@PathVariable String id, HttpServletRequest request) {
        var invitation = service.get(CurrentActor.fromRequest(request), id);
        return ResponseEntity.ok(ApiResponse.<VideoInvitationResponse>builder()
                .success(true).message("Video invitation retrieved").payload(invitation).build());
    }

    @PostMapping("/video-calls/{id}/accept")
    public ResponseEntity<ApiResponse<VideoInvitationResponse>> accept(@PathVariable String id, HttpServletRequest request) {
        var invitation = service.accept(CurrentActor.fromRequest(request), id);
        return ResponseEntity.ok(ApiResponse.<VideoInvitationResponse>builder()
                .success(true).message("Video invitation accepted").payload(invitation).build());
    }

    @PostMapping("/video-calls/{id}/decline")
    public ResponseEntity<ApiResponse<VideoInvitationResponse>> decline(@PathVariable String id, HttpServletRequest request) {
        var invitation = service.decline(CurrentActor.fromRequest(request), id);
        return ResponseEntity.ok(ApiResponse.<VideoInvitationResponse>builder()
                .success(true).message("Video invitation declined").payload(invitation).build());
    }

    @DeleteMapping("/video-calls/{id}")
    public ResponseEntity<ApiResponse<VideoInvitationResponse>> cancel(@PathVariable String id, HttpServletRequest request) {
        var invitation = service.cancel(CurrentActor.fromRequest(request), id);
        return ResponseEntity.ok(ApiResponse.<VideoInvitationResponse>builder()
                .success(true).message("Video invitation cancelled").payload(invitation).build());
    }
}
