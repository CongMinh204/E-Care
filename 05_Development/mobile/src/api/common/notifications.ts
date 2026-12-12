import { apiRequest } from '../client'

export interface NotificationList {
  unreadCount: number
  items: {
    notificationId: number
    title: string
    content: string
    read: boolean
  }[]
}

export function fetchNotifications() {
  return apiRequest<NotificationList>('/api/v1/notifications?limit=20')
}
