// Types matching the back-end DTOs of /api/v1/auth (LoginResponse, UserInfoResponse).

export type Role =
  | 'ELDERLY'
  | 'FAMILY_MEMBER'
  | 'DOCTOR'
  | 'NURSE'
  | 'CAREGIVER'
  | 'STAFF'
  | 'ADMINISTRATOR'

/** Roles that use the web app. The other roles use the mobile app. */
export type WebRole = 'DOCTOR' | 'STAFF' | 'ADMINISTRATOR'

export interface UserInfo {
  userId: number
  fullName: string
  email: string | null
  phone: string
  role: Role
}

export interface LoginResponse {
  token: string
  /** ISO date-time */
  expiresAt: string
  user: UserInfo
}
