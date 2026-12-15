import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { requestPasswordReset, resetPassword } from '../api/common/auth'
import { ApiError } from '../api/client'
import { Icon } from '../components/Icon'
import { PasswordInput } from '../components/PasswordInput'
import { errorKey } from '../i18n/errors'
import '../css/LoginPage.css'

// Same rule as the back end (BR-22): 8+ characters, an uppercase letter, a number, a special character.
const PASSWORD_RULE = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/
// The back end allows a new code after this many seconds.
const RESEND_SECONDS = 60

type Step = 'request' | 'reset' | 'done'

/** UC-03 Reset Password (mock-up Web_QuenMatKhau): ask for a code, then enter the code and a new password. */
export function ForgotPasswordPage() {

  const [step, setStep] = useState<Step>('request')
  const [identifier, setIdentifier] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0) // time before "send again" works

  // Count down once per second while the wait is running.
  useEffect(() => {
    if (secondsLeft <= 0) return
    const timer = setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft])

  // Ask for a code (first time, or "send again").
  const sendCode = async () => {
    setSubmitting(true)
    setError(null)
    try {
      await requestPasswordReset(identifier.trim())
      setStep('reset')
      setSecondsLeft(RESEND_SECONDS)
    } catch (err) {
      setError(errorKey(err instanceof ApiError ? err.code : 'UNKNOWN'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!identifier.trim()) {
      setError('Vui lòng nhập email hoặc số điện thoại.')
      return
    }
    void sendCode()
  }

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!otp.trim() || !password) {
      setError('Vui lòng nhập mã xác nhận và mật khẩu mới.')
      return
    }
    if (!PASSWORD_RULE.test(password)) {
      setError('Mật khẩu ít nhất 8 ký tự, gồm chữ hoa, số và ký tự đặc biệt.')
      return
    }
    if (password !== confirm) {
      setError('Mật khẩu nhập lại không khớp.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await resetPassword(identifier.trim(), otp.trim(), password)
      setStep('done')
    } catch (err) {
      setError(errorKey(err instanceof ApiError ? err.code : 'UNKNOWN'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login">
      <section className="login-panel">
        <div className="login-card">
          <div>
            <h1 className="login-title">Quên mật khẩu</h1>
            <p className="login-subtitle">{step === 'request' ? 'Nhập email hoặc số điện thoại của tài khoản để nhận mã xác nhận.' : 'Nếu tài khoản hợp lệ, mã xác nhận 6 chữ số đã được gửi. Mã có hiệu lực 10 phút.'}</p>
          </div>

          {step === 'request' && (
            <form className="login-card-form" onSubmit={handleRequest} noValidate>
              <div className="field">
                <label htmlFor="forgot-identifier">Email hoặc số điện thoại</label>
                <div className="field-input">
                  <span className="field-icon">
                    <Icon name="user" />
                  </span>
                  <input
                    id="forgot-identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="Nhập email hoặc số điện thoại"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Đang gửi…' : 'Gửi mã'}
              </button>
            </form>
          )}

          {step === 'reset' && (
            <form className="login-card-form" onSubmit={handleReset} noValidate>
              <div className="field">
                <label htmlFor="forgot-otp">Mã xác nhận</label>
                <div className="field-input">
                  <span className="field-icon">
                    <Icon name="shield" />
                  </span>
                  <input
                    id="forgot-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="Nhập mã 6 chữ số"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="forgot-password">Mật khẩu mới</label>
                <PasswordInput
                  id="forgot-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <div className="field">
                <label htmlFor="forgot-confirm">Nhập lại mật khẩu mới</label>
                <PasswordInput
                  id="forgot-confirm"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <div className="login-subtitle">Mật khẩu ít nhất 8 ký tự, gồm chữ hoa, số và ký tự đặc biệt.</div>
              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Đang đổi…' : 'Đổi mật khẩu'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={submitting || secondsLeft > 0}
                onClick={() => void sendCode()}
              >
                {secondsLeft > 0 ? `Gửi lại mã sau ${secondsLeft}s` : 'Gửi lại mã'}
              </button>
            </form>
          )}

          {step === 'done' && <div className="login-info">Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.</div>}

          <Link to="/login" className={step === 'done' ? 'btn-primary' : 'btn-secondary'}>
            Quay lại đăng nhập
          </Link>
        </div>
      </section>
    </div>
  )
}
