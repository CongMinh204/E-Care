import { createContext, useContext } from 'react'
import type { UserInfo } from '../types/auth'

export interface AuthValue {
  /** Logged-in user, or null. */
  user: UserInfo | null
  /** True while the saved token is being checked at start. */
  loading: boolean
  /** Throws ApiError when the login is refused. */
  login: (identifier: string, password: string) => Promise<UserInfo>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
