import { Navigate } from 'react-router-dom'
import { useAuth } from './auth-context'
import { HOME_PATH, isWebRole } from './menus'

/** "/" and unknown paths: home screen of the logged-in role, otherwise the login page. */
export function RootRedirect() {
  const { user, loading } = useAuth()
  if (loading) return null
  if (user && isWebRole(user.role)) return <Navigate to={HOME_PATH[user.role]} replace />
  return <Navigate to="/login" replace />
}
