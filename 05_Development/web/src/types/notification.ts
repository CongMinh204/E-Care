// Types matching the back-end DTOs of /api/notifications (dto/notification).

export interface NotificationItem {
  notificationId: number
  notificationType: string
  title: string
  content: string | null
  referenceType: string | null
  referenceId: number | null
  read: boolean
  /** ISO date-time, or null while unread. */
  readAt: string | null
}

export interface NotificationList {
  unreadCount: number
  items: NotificationItem[]
}
