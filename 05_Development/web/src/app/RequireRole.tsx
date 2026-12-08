import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useI18n } from '../i18n/context'
import type { WebRole } from '../types/auth'
import { useAuth } from './auth-context'
import { HOME_PATH, isWebRole } from './menus'

interface RequireRoleProps {
  /** Roles allowed to open the page. */
  roles: readonly WebRole[]
  children: ReactNode
}

/** Sends guests to the login page and users of another role to their own home screen. */
export function RequireRole({ roles, children }: RequireRoleProps) {
  const { user, loading } = useAuth()
  const { t } = useI18n()
  const location = useLocation()

  if (loading) return <div className="page-loading">{t('common.loading')}</div>
  if (!user || !isWebRole(user.role)) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (!roles.includes(user.role)) return <Navigate to={HOME_PATH[user.role]} replace />
  return <>{children}</>
}
