package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.live.LiveAlert;
import com.ecare.backend.dto.live.ResolveAlertRequest;
import com.ecare.backend.dto.live.VitalHistoryResponse;
import com.ecare.backend.dto.live.WatchDashboardResponse;
import com.ecare.backend.service.CurrentActor;
import com.ecare.backend.service.WatchService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Live vitals and alerts of the watch board (UC-37 View Vital Signs, UC-39/40/41 alerts). */
@RestController
@RequestMapping("/api/v1/watch")
@RequiredArgsConstructor
public class WatchController {

    private final WatchService watchService;

    /** GET /api/v1/watch/dashboard */
    @GetMapping("/dashboard")
    public ResponseEntity<ApiResponse<WatchDashboardResponse>> dashboard(HttpServletRequest httpRequest) {
        var dashboard = watchService.dashboard(CurrentActor.fromRequest(httpRequest));
        return ok(dashboard, "Request successful");
    }

    /** GET /api/v1/watch/vitals/history?metric=hr|spo2 */
    @GetMapping("/vitals/history")
    public ResponseEntity<ApiResponse<VitalHistoryResponse>> history(
            @RequestParam(defaultValue = "hr") String metric, HttpServletRequest httpRequest) {
        var history = watchService.history(CurrentActor.fromRequest(httpRequest), metric);
        return ok(history, "Request successful");
    }

    /** GET /api/v1/watch/alerts */
    @GetMapping("/alerts")
    public ResponseEntity<ApiResponse<List<LiveAlert>>> alerts(HttpServletRequest httpRequest) {
        var alerts = watchService.alerts(CurrentActor.fromRequest(httpRequest));
        return ok(alerts, "Request successful");
    }

    /** POST /api/v1/watch/alerts/{id}/acknowledge */
    @PostMapping("/alerts/{alertId}/acknowledge")
    public ResponseEntity<ApiResponse<Void>> acknowledge(@PathVariable long alertId, HttpServletRequest httpRequest) {
        watchService.acknowledge(CurrentActor.fromRequest(httpRequest), alertId);
        return ok(null, "Alert acknowledged");
    }

    /** POST /api/v1/watch/alerts/{id}/resolve (the responsible doctor) */
    @PostMapping("/alerts/{alertId}/resolve")
    public ResponseEntity<ApiResponse<Void>> resolve(@PathVariable long alertId,
                                                     @Valid @RequestBody ResolveAlertRequest request,
                                                     HttpServletRequest httpRequest) {
        watchService.resolve(CurrentActor.fromRequest(httpRequest), alertId, request.note());
        return ok(null, "Alert resolved");
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T payload, String message) {
        return ResponseEntity.ok(ApiResponse.<T>builder().success(true).message(message).payload(payload).build());
    }
}
