package com.ecare.backend.service;

import com.ecare.backend.dto.notification.NotificationListResponse;
import com.ecare.backend.dto.notification.NotificationResponse;
import com.ecare.backend.entity.Notification;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.NotificationRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC-47 View Notifications: every user sees and marks only their own in-app notifications. */
@Service
@RequiredArgsConstructor
public class NotificationService {

    static final int MAX_LIMIT = 50;

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    @Transactional
    public void send(Integer recipientUserId, String type, String title, String content,
                     String referenceType, Long referenceId) {
        if (recipientUserId == null) {
            return;
        }
        User recipient = userRepository.findById(recipientUserId).orElse(null);
        if (recipient == null) {
            return;
        }
        Notification notification = new Notification();
        notification.setRecipientUser(recipient);
        notification.setNotificationType(type);
        notification.setTitle(title);
        notification.setContent(content);
        notification.setReferenceType(referenceType);
        notification.setReferenceId(referenceId);
        notification.setIsRead(false);
        notificationRepository.save(notification);
    }

    @Transactional(readOnly = true)
    public NotificationListResponse list(Integer userId, int limit) {
        int size = Math.clamp(limit, 1, MAX_LIMIT);
        List<NotificationResponse> items = notificationRepository
                .findByRecipientUser_UserIdOrderByIdDesc(userId, PageRequest.of(0, size))
                .stream()
                .map(NotificationResponse::from)
                .toList();
        long unread = notificationRepository.countByRecipientUser_UserIdAndIsReadFalse(userId);
        return new NotificationListResponse(unread, items);
    }

    /** Marks one notification as read; a notification of another user is answered as not found. */
    @Transactional
    public void markRead(Integer userId, Long notificationId) {
        Notification notification = notificationRepository.findByIdAndRecipientUser_UserId(notificationId, userId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOTIFICATION_NOT_FOUND));
        if (!Boolean.TRUE.equals(notification.getIsRead())) {
            notification.setIsRead(true);
            notification.setReadAt(LocalDateTime.now());
        }
    }

    @Transactional
    public void markAllRead(Integer userId) {
        notificationRepository.markAllRead(userId, LocalDateTime.now());
    }
}
