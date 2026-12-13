import { createContext, useContext } from 'react'
import type { UserInfo } from '../types/auth'

export interface AuthValue {
  /** The logged-in user, or null for a guest. */
  user: UserInfo | null
  /** True while the saved token is being checked at start. */
  loading: boolean
  login: (identifier: string, password: string) => Promise<UserInfo>
  logout: () => Promise<void>
  /** Replaces the logged-in user after the profile is saved, so names on other screens update. */
  updateUser: (user: UserInfo) => void
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
