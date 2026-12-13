import { createContext, useContext } from 'react'
import type { Profile, UserInfo } from '../types/auth'

export interface AuthValue {
  /** Logged-in user, or null. */
  user: UserInfo | null
  /** True while the saved token is being checked at start. */
  loading: boolean
  /** Throws ApiError when the login is refused. */
  login: (identifier: string, password: string) => Promise<UserInfo>
  logout: () => Promise<void>
  /** UC-05: saves the full name and updates the logged-in user. Throws ApiError when refused. */
  updateProfile: (fullName: string, bio?: string) => Promise<Profile>
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
