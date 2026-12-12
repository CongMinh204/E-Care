// Types matching the back-end DTOs of /api/v1/notifications (UC-47 View Notifications).

export interface NotificationItem {
  notificationId: number
  /** For example APPOINTMENT_CHECK_IN, CAREGIVER_TASK_ASSIGNED, FAMILY_LINK_REQUEST. */
  notificationType: string
  title: string
  content: string | null
  /** What the notification is about, for example "Appointment" or "CaregiverTask". */
  referenceType: string | null
  referenceId: number | null
  read: boolean
  /** ISO date-time, or null while unread. */
  readAt: string | null
}

export interface NotificationList {
  /** Unread notifications of the user (all of them, not only the ones returned). */
  unreadCount: number
  /** Newest first. */
  items: NotificationItem[]
}
