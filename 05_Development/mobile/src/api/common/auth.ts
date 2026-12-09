import type { LoginResponse, UserInfo } from '../../types/auth'
import { apiRequest } from '../client'

/** UC-01 Login. identifier = phone number or email. */
export function login(identifier: string, password: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { identifier, password, platform: 'MOBILE' },
    auth: false,
  })
}

export function fetchCurrentUser(): Promise<UserInfo> {
  return apiRequest<UserInfo>('/api/v1/auth/me')
}

/** UC-02 Logout (the back end only writes the audit log; the app deletes the token). */
export function logout(): Promise<void> {
  return apiRequest<void>('/api/v1/auth/logout', { method: 'POST' })
}
