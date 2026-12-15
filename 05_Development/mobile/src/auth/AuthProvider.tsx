import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authApi from '../api/common/auth'
import { ApiError, setRequestToken, setUnauthorizedHandler } from '../api/client'
import { loadToken, saveToken } from '../api/tokenStorage'
import { isMobileRole, type UserInfo } from '../types/auth'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null)
  const [loading, setLoading] = useState(true)

  const clearSession = useCallback(() => {
    setRequestToken(null)
    void saveToken(null)
    setUser(null)
  }, [])

  // A 401 on any later call (token expired, account locked) ends the session.
  useEffect(() => {
    setUnauthorizedHandler(clearSession)
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  // Check the saved token once at start.
  useEffect(() => {
    let cancelled = false
    const restore = async () => {
      try {
        const token = await loadToken()
        if (!token) return
        setRequestToken(token)
        const me = await authApi.fetchCurrentUser()
        if (cancelled) return
        if (isMobileRole(me.role)) setUser(me)
        else clearSession()
      } catch {
        if (!cancelled) clearSession()
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void restore()
    return () => {
      cancelled = true
    }
  }, [clearSession])

  const login = useCallback(async (identifier: string, password: string) => {
    const response = await authApi.login(identifier, password)
    if (!isMobileRole(response.user.role)) {
      // The back end already refuses this (WRONG_PLATFORM); kept as a safety net.
      throw new ApiError(403, 'WRONG_PLATFORM')
    }
    setRequestToken(response.token)
    await saveToken(response.token)
    setUser(response.user)
    return response.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // The session ends on this side even if the server cannot be reached.
    }
    clearSession()
  }, [clearSession])

  const value = useMemo(
    () => ({ user, loading, login, logout, updateUser: setUser }),
    [user, loading, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
