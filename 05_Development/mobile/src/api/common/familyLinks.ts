import { apiRequest } from '../client'

export interface FamilyLinkItem {
  id: number
  patientId: number
  familyMemberId: number
  counterpartUserId: number | null
  counterpartName: string
  counterpartPhone: string
  relationship: string
  primaryContact: boolean
  status: 'Pending' | 'Accepted' | 'Rejected'
  requestedBy: number
  requestedAt: string
  respondedAt: string | null
}

export interface FamilyLinkGroup {
  incomingPending: FamilyLinkItem[]
  outgoingPending: FamilyLinkItem[]
  accepted: FamilyLinkItem[]
}

export function fetchFamilyLinks(): Promise<FamilyLinkGroup> {
  return apiRequest<FamilyLinkGroup>('/api/v1/family-links')
}

export function sendFamilyLinkRequest(body: {
  phone: string
  relationship: string
}): Promise<FamilyLinkItem> {
  return apiRequest<FamilyLinkItem>('/api/v1/family-links/requests', {
    method: 'POST',
    body,
  })
}

export function acceptFamilyLink(id: number): Promise<FamilyLinkItem> {
  return apiRequest<FamilyLinkItem>(`/api/v1/family-links/${id}/accept`, {
    method: 'POST',
  })
}

export function rejectFamilyLink(id: number): Promise<void> {
  return apiRequest<void>(`/api/v1/family-links/${id}/reject`, {
    method: 'POST',
  })
}

export function removeFamilyLink(id: number): Promise<void> {
  return apiRequest<void>(`/api/v1/family-links/${id}`, {
    method: 'DELETE',
  })
}
