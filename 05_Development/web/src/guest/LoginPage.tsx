import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../app/auth-context'
import { HOME_PATH, MENUS, isWebRole } from '../app/menus'
import { Icon } from '../components/Icon'
import { PasswordInput } from '../components/PasswordInput'
import { errorKey } from '../i18n/errors'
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
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: unknown } | null)?.from

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!loading && user && isWebRole(user.role)) {
    return <Navigate to={HOME_PATH[user.role]} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!identifier.trim() || !password) {
      setError('Vui lòng nhập email hoặc số điện thoại và mật khẩu.')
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
          <span className="login-brand-name">E-Care</span>
        </div>
        <h2 className="login-hero-title">Quản lý chăm sóc người cao tuổi trên một nền tảng</h2>
        <ul className="login-features">
          <li>
            <Icon name="activity" size={22} />
            Theo dõi chỉ số sinh tồn và cảnh báo theo ngưỡng
          </li>
          <li>
            <Icon name="clipboard" size={22} />
            Y lệnh, đơn thuốc và kế hoạch chăm sóc tập trung
          </li>
          <li>
            <Icon name="shield" size={22} />
            Phân quyền theo vai trò, có nhật ký hệ thống
          </li>
        </ul>
      </section>

      <section className="login-panel">
        <form className="login-card" onSubmit={handleSubmit} noValidate>
          <div>
            <h1 className="login-title">Đăng nhập</h1>
            <p className="login-subtitle">Dành cho bác sĩ, nhân viên trung tâm và quản trị viên.</p>
          </div>

          <div className="field">
            <label htmlFor="login-identifier">Email hoặc số điện thoại</label>
            <div className="field-input">
              <span className="field-icon">
                <Icon name="user" />
              </span>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                placeholder="Nhập email hoặc số điện thoại"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="login-password">Mật khẩu</label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder="Nhập mật khẩu"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
          </div>

          <Link to="/forgot-password" className="login-forgot">
            Quên mật khẩu?
          </Link>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        </form>
      </section>
    </div>
  )
}
