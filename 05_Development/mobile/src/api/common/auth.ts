import type { LoginResponse, RegisterInput, UserInfo } from '../../types/auth'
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

/** UC-03 step 1: ask for a 6-digit code. The answer is the same whether or not the account exists. */
export function requestPasswordReset(identifier: string): Promise<void> {
  return apiRequest<void>('/api/v1/auth/forgot-password', { method: 'POST', body: { identifier }, auth: false })
}

/** UC-03 step 2: send the code with the new password. */
export function resetPassword(identifier: string, otp: string, newPassword: string): Promise<void> {
  return apiRequest<void>('/api/v1/auth/reset-password', {
    method: 'POST',
    body: { identifier, otp, newPassword },
    auth: false,
  })
}

/** UC-08 Register Account. The account is created; the user logs in afterwards. */
export function register(input: RegisterInput): Promise<UserInfo> {
  return apiRequest<UserInfo>('/api/v1/auth/register', { method: 'POST', body: input, auth: false })
}
