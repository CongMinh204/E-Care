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

export const startVideoCall = (patientId: number) =>
  apiRequest<VideoInvitation>(`/api/v1/doctor/patients/${patientId}/video-calls`, { method: 'POST' })
export const getVideoCall = (id: string) =>
  apiRequest<VideoInvitation>(`/api/v1/video-calls/${encodeURIComponent(id)}`)
export const cancelVideoInvitation = (id: string) =>
  apiRequest<VideoInvitation>(`/api/v1/video-calls/${encodeURIComponent(id)}`, { method: 'DELETE' })
