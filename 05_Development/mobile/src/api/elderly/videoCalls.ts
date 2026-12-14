import { apiRequest } from '../client'

export type VideoInvitationStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED'
export interface VideoInvitation {
  invitationId: string
  patientId: number
  doctorName: string
  status: VideoInvitationStatus
  invitationExpiresAt: string
  roomExpiresAt: string
  roomUrl?: string
}

export const fetchIncomingVideoInvitation = async () =>
  (await apiRequest<VideoInvitation | null>('/api/v1/video-calls/incoming')) ?? null
export const getVideoInvitation = (id: string) =>
  apiRequest<VideoInvitation>(`/api/v1/video-calls/${encodeURIComponent(id)}`)
export const acceptVideoInvitation = (id: string) =>
  apiRequest<VideoInvitation>(`/api/v1/video-calls/${encodeURIComponent(id)}/accept`, { method: 'POST' })
export const declineVideoInvitation = (id: string) =>
  apiRequest<VideoInvitation>(`/api/v1/video-calls/${encodeURIComponent(id)}/decline`, { method: 'POST' })
