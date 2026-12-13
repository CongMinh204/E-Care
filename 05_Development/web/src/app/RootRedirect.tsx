import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './auth-context'
import { HOME_PATH, isWebRole } from './menus'

/**
 * "/" and unknown paths: home screen of the logged-in role. A guest sees guestHome ("/") or,
 * when there is none (unknown path), is sent to "/".
 */
export function RootRedirect({ guestHome }: { guestHome?: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return null
  if (user && isWebRole(user.role)) return <Navigate to={HOME_PATH[user.role]} replace />
  return guestHome ?? <Navigate to="/" replace />
}
