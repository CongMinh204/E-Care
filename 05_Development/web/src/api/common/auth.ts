import type { LoginResponse, Profile, UserInfo } from '../../types/auth'
import { apiRequest } from '../client'

/** UC-01 Login. identifier = phone number or email. */
export function login(identifier: string, password: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { identifier, password, platform: 'WEB' },
    auth: false,
  })
}

export function fetchCurrentUser(): Promise<UserInfo> {
  return apiRequest<UserInfo>('/api/v1/auth/me')
}

/** UC-05: the account and the details of the role, for the profile screen. */
export function fetchProfile(): Promise<Profile> {
  return apiRequest<Profile>('/api/v1/auth/me/profile')
}

/** UC-05 Update Personal Profile: changes the full name (and the bio of a Doctor). Returns the saved profile. */
export function updateProfile(fullName: string, bio?: string): Promise<Profile> {
  return apiRequest<Profile>('/api/v1/auth/me/profile', { method: 'PUT', body: { fullName, bio } })
}

/** UC-02 Logout (the back end only writes the audit log; the app deletes the token). */
export function logout(): Promise<void> {
  return apiRequest<void>('/api/v1/auth/logout', { method: 'POST' })
}

/** UC-03 step 1: ask for a code. The answer is the same whether or not the account exists. */
export function requestPasswordReset(identifier: string): Promise<void> {
  return apiRequest<void>('/api/v1/auth/forgot-password', { method: 'POST', body: { identifier }, auth: false })
}

/** UC-03 step 2: send the code with the new password. Throws ApiError INVALID_OTP when the code is wrong or expired. */
export function resetPassword(identifier: string, otp: string, newPassword: string): Promise<void> {
  return apiRequest<void>('/api/v1/auth/reset-password', {
    method: 'POST',
    body: { identifier, otp, newPassword },
    auth: false,
  })
}
