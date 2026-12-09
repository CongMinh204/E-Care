import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../app/auth-context'
import { HOME_PATH, MENUS, isWebRole } from '../app/menus'
import { Icon } from '../components/Icon'
import { errorKey, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { WebRole } from '../types/auth'
import '../css/LoginPage.css'

/** The page asked before login, if the role may open it; otherwise the role's home screen. */
function targetAfterLogin(role: WebRole, from: unknown): string {
  if (typeof from === 'string' && (from === '/profile' || MENUS[role].some((item) => item.path === from))) {
    return from
  }
  return HOME_PATH[role]
}

/** UC-01 Login on the web (mock-up Web_DangNhap). */
export function LoginPage() {
  const { user, loading, login } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: unknown } | null)?.from

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!loading && user && isWebRole(user.role)) {
    return <Navigate to={HOME_PATH[user.role]} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!identifier.trim() || !password) {
      setError('login.empty')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const loggedIn = await login(identifier.trim(), password)
      if (isWebRole(loggedIn.role)) navigate(targetAfterLogin(loggedIn.role, from), { replace: true })
    } catch (err) {
      setError(errorKey(err instanceof ApiError ? err.code : 'UNKNOWN'))
      setSubmitting(false)
    }
  }

  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-brand">
          <span className="login-brand-icon">
            <Icon name="heart" size={26} />
          </span>
          <span className="login-brand-name">{t('app.name')}</span>
        </div>
        <h2 className="login-hero-title">{t('login.heroTitle')}</h2>
        <ul className="login-features">
          <li>
            <Icon name="activity" size={22} />
            {t('login.feature.vitals')}
          </li>
          <li>
            <Icon name="clipboard" size={22} />
            {t('login.feature.orders')}
          </li>
          <li>
            <Icon name="shield" size={22} />
            {t('login.feature.roles')}
          </li>
        </ul>
      </section>

      <section className="login-panel">
        <form className="login-card" onSubmit={handleSubmit} noValidate>
          <div>
            <h1 className="login-title">{t('login.title')}</h1>
            <p className="login-subtitle">{t('login.subtitle')}</p>
          </div>

          <div className="field">
            <label htmlFor="login-identifier">{t('login.identifier')}</label>
            <div className="field-input">
              <span className="field-icon">
                <Icon name="user" />
              </span>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                placeholder={t('login.identifierPlaceholder')}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="login-password">{t('login.password')}</label>
            <div className="field-input">
              <span className="field-icon">
                <Icon name="lock" />
              </span>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder={t('login.passwordPlaceholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <Link to="/forgot-password" className="login-forgot">
            {t('login.forgot')}
          </Link>

          {error && (
            <div className="login-error" role="alert">
              {t(error)}
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? t('login.submitting') : t('login.submit')}
          </button>
        </form>
      </section>
    </div>
  )
}
