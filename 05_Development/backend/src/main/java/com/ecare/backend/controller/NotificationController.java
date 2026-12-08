package com.ecare.backend.controller;

import com.ecare.backend.dto.notification.NotificationListResponse;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-47 View Notifications, for every role (web bell and mobile). */
@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    /** GET /api/notifications?limit=20 */
    @GetMapping
    public NotificationListResponse list(@AuthenticationPrincipal AuthenticatedUser user,
                                         @RequestParam(defaultValue = "20") int limit) {
        return notificationService.list(user.userId(), limit);
    }

    /** PATCH /api/notifications/{id}/read */
    @PatchMapping("/{notificationId}/read")
    public ResponseEntity<Void> markRead(@AuthenticationPrincipal AuthenticatedUser user,
                                         @PathVariable Long notificationId) {
        notificationService.markRead(user.userId(), notificationId);
        return ResponseEntity.noContent().build();
    }

    /** PATCH /api/notifications/read-all */
    @PatchMapping("/read-all")
    public ResponseEntity<Void> markAllRead(@AuthenticationPrincipal AuthenticatedUser user) {
        notificationService.markAllRead(user.userId());
        return ResponseEntity.noContent().build();
    }
}
