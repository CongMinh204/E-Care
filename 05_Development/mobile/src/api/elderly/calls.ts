import { apiRequest } from '../client'

export function requestCallToken() {
  return apiRequest<{ token: string; userId: string }>('/api/v1/calls/token', { method: 'POST' })
}

export function verifyIncomingCall(caller: string) {
  return apiRequest<{ doctorName: string }>(`/api/v1/calls/incoming/${encodeURIComponent(caller)}`, { method: 'POST' })
}
