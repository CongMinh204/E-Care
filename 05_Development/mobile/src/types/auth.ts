// Types matching the back-end DTOs of /api/v1/auth (LoginResponse, UserInfoResponse).

export type Role =
  | 'ELDERLY'
  | 'FAMILY_MEMBER'
  | 'DOCTOR'
  | 'NURSE'
  | 'CAREGIVER'
  | 'STAFF'
  | 'ADMINISTRATOR'

/** Roles that use the mobile app. The other roles use the web app. */
export type MobileRole = 'ELDERLY' | 'FAMILY_MEMBER' | 'NURSE' | 'CAREGIVER'

export const MOBILE_ROLES: readonly MobileRole[] = ['ELDERLY', 'FAMILY_MEMBER', 'NURSE', 'CAREGIVER']

export function isMobileRole(role: Role): role is MobileRole {
  return (MOBILE_ROLES as readonly Role[]).includes(role)
}

export interface UserInfo {
  userId: number
  fullName: string
  email: string | null
  cccd: string
  phone: string
  gender?: string | null
  role: Role
}

export interface LoginResponse {
  token: string
  /** ISO date-time */
  expiresAt: string
  user: UserInfo
}

/** Body of UC-08 Register Account. Elderly needs dateOfBirth and gender; Family Member needs email and address. */
export interface RegisterInput {
  accountType: 'ELDERLY' | 'FAMILY_MEMBER'
  fullName: string
  phone: string
  email?: string
  cccd: string
  password: string
  acceptTerms: boolean
  dateOfBirth?: string // yyyy-mm-dd
  gender?: 'MALE' | 'FEMALE' | 'OTHER'
  address?: string
}
