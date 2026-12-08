import type { NotificationList } from '../types/notification'
import { apiRequest } from './client'

/** UC-47: newest notifications of the logged-in user and the unread count. */
export function fetchNotifications(limit = 20): Promise<NotificationList> {
  return apiRequest<NotificationList>(`/api/notifications?limit=${limit}`)
}

export function markNotificationRead(notificationId: number): Promise<void> {
  return apiRequest<void>(`/api/notifications/${notificationId}/read`, { method: 'PATCH' })
}

export function markAllNotificationsRead(): Promise<void> {
  return apiRequest<void>('/api/notifications/read-all', { method: 'PATCH' })
}
