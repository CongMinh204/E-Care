package com.ecare.backend.repository;

import com.ecare.backend.entity.Notification;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    boolean existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
            Integer recipientUserId,
            String notificationType,
            String referenceType,
            Long referenceId);
}
