package com.ecare.backend.repository;

import com.ecare.backend.entity.Notification;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    /** Newest first. The table has no creation time, so the id (IDENTITY) gives the order. */
    List<Notification> findByRecipientUser_UserIdOrderByIdDesc(Integer recipientUserId, Pageable page);

    long countByRecipientUser_UserIdAndIsReadFalse(Integer recipientUserId);

    Optional<Notification> findByIdAndRecipientUser_UserId(Long id, Integer recipientUserId);

    @Modifying
    @Query("update Notification n set n.isRead = true, n.readAt = :readAt "
            + "where n.recipientUser.userId = :userId and n.isRead = false")
    int markAllRead(@Param("userId") Integer recipientUserId, @Param("readAt") LocalDateTime readAt);

    boolean existsByRecipientUserUserIdAndNotificationTypeAndReferenceTypeAndReferenceId(
            Integer recipientUserId,
            String notificationType,
            String referenceType,
            Long referenceId);
}
