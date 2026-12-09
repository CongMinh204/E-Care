package com.ecare.backend.dto.notification;

import com.ecare.backend.entity.Notification;
import java.time.LocalDateTime;

/** One in-app notification of the logged-in user. */
public record NotificationResponse(
        Long notificationId,
        String notificationType,
        String title,
        String content,
        String referenceType,
        Long referenceId,
        boolean read,
        LocalDateTime readAt) {

    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(n.getId(), n.getNotificationType(), n.getTitle(), n.getContent(),
                n.getReferenceType(), n.getReferenceId(), Boolean.TRUE.equals(n.getIsRead()), n.getReadAt());
    }
}
