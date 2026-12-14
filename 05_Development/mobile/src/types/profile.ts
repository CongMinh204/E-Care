// Types matching the back-end DTOs of GET/PUT /api/v1/auth/me/profile (ProfileResponse, UpdateProfileRequest).
import type { UserInfo } from './auth'

export type Gender = 'MALE' | 'FEMALE' | 'OTHER'

/** Details of an Elderly or Family Member user. dateOfBirth and gender are set for an Elderly user only. */
export interface PersonalDetails {
  dateOfBirth: string | null // yyyy-mm-dd
  gender: Gender | null
  address: string | null
  /** Accepted family links. */
  linkedCount: number
}

export interface Profile {
  user: UserInfo
  personal: PersonalDetails | null
}

/** A field left out (or null) stays as it is. An empty email clears it, which only an Elderly user may do. */
export interface UpdateProfileInput {
  fullName: string
  email?: string
  dateOfBirth?: string
  gender?: Gender
  address?: string
}
