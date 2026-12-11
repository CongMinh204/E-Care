package com.ecare.backend.dto.notification;

import java.util.List;

/** The newest notifications of the logged-in user and how many of all their notifications are unread. */
public record NotificationListResponse(
        long unreadCount,
        List<NotificationResponse> items) {
}
