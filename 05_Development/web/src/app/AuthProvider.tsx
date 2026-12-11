import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authApi from '../api/common/auth'
import { ApiError, getToken, setToken, setUnauthorizedHandler } from '../api/client'
import type { UserInfo } from '../types/auth'
import { AuthContext } from './auth-context'
import { isWebRole } from './menus'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null)
  const [loading, setLoading] = useState(() => getToken() !== null)

  const clearSession = useCallback(() => {
    setToken(null)
    setUser(null)
  }, [])

  // A 401 on any later call (token expired, account locked) ends the session.
  useEffect(() => {
    setUnauthorizedHandler(clearSession)
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  // Check the saved token once at start.
  useEffect(() => {
    if (!getToken()) return
    let cancelled = false
    authApi
      .fetchCurrentUser()
      .then((me) => {
        if (cancelled) return
        if (isWebRole(me.role)) setUser(me)
        else clearSession()
      })
      .catch(() => {
        if (!cancelled) clearSession()
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [clearSession])

  const login = useCallback(async (identifier: string, password: string) => {
    const response = await authApi.login(identifier, password)
    if (!isWebRole(response.user.role)) {
      // The back end already refuses this (WRONG_PLATFORM); kept as a safety net.
      throw new ApiError(403, 'WRONG_PLATFORM')
    }
    setToken(response.token)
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

  const updateProfile = useCallback(async (fullName: string, bio?: string) => {
    const saved = await authApi.updateProfile(fullName, bio)
    setUser(saved.user)
    return saved
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, logout, updateProfile }),
    [user, loading, login, logout, updateProfile],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
