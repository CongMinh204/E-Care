import type { Profile, UpdateProfileInput } from '../../types/profile'
import { apiRequest } from '../client'

/** UC-05: the logged-in user's own profile. */
export function fetchProfile(): Promise<Profile> {
  return apiRequest<Profile>('/api/v1/auth/me/profile')
}

/** UC-05 Update Personal Profile (name, email, and for an Elderly user date of birth, gender, address). */
export function updateProfile(input: UpdateProfileInput): Promise<Profile> {
  return apiRequest<Profile>('/api/v1/auth/me/profile', { method: 'PUT', body: input })
}
