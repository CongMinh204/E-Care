package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.call.CallTokenResponse;
import com.ecare.backend.dto.call.IncomingCallResponse;
import com.ecare.backend.service.CallService;
import com.ecare.backend.service.CurrentActor;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CallController {
    private final CallService callService;

    @PostMapping("/calls/token")
    public ResponseEntity<ApiResponse<CallTokenResponse>> receive(HttpServletRequest request) {
        var token = callService.receive(CurrentActor.fromRequest(request));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(
                ApiResponse.<CallTokenResponse>builder()
                        .success(true)
                        .message("Call token issued")
                        .payload(token)
                        .build()
        );
    }

    @PostMapping("/doctor/patients/{patientId}/calls")
    public ResponseEntity<ApiResponse<CallTokenResponse>> start(@PathVariable Integer patientId,
                                                               HttpServletRequest request) {
        var call = callService.start(CurrentActor.fromRequest(request), patientId);
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(
                ApiResponse.<CallTokenResponse>builder()
                        .success(true)
                        .message("Call invitation created")
                        .payload(call)
                        .build()
        );
    }

    @PostMapping("/calls/incoming/{caller}")
    public ResponseEntity<ApiResponse<IncomingCallResponse>> claim(@PathVariable String caller,
                                                                  HttpServletRequest request) {
        var invitation = callService.claim(CurrentActor.fromRequest(request), caller);
        return ResponseEntity.ok(
                ApiResponse.<IncomingCallResponse>builder()
                        .success(true)
                        .message("Caller verified")
                        .payload(invitation)
                        .build()
        );
    }
}
