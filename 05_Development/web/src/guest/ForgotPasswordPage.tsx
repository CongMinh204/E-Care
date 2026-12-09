import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { requestPasswordReset, resetPassword } from '../api/auth'
import { ApiError } from '../api/client'
import { Icon } from '../components/Icon'
import { errorKey, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import './LoginPage.css'

// Same rule as the back end (BR-22): 8+ characters, an uppercase letter, a number, a special character.
const PASSWORD_RULE = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/
// The back end allows a new code after this many seconds.
const RESEND_SECONDS = 60

type Step = 'request' | 'reset' | 'done'

/** UC-03 Reset Password (mock-up Web_QuenMatKhau): ask for a code, then enter the code and a new password. */
export function ForgotPasswordPage() {
  const { t } = useI18n()

  const [step, setStep] = useState<Step>('request')
  const [identifier, setIdentifier] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)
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
      setError('forgot.emptyRequest')
      return
    }
    void sendCode()
  }

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!otp.trim() || !password) {
      setError('forgot.emptyReset')
      return
    }
    if (!PASSWORD_RULE.test(password)) {
      setError('forgot.passwordRule')
      return
    }
    if (password !== confirm) {
      setError('forgot.mismatch')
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
            <h1 className="login-title">{t('page.forgot.title')}</h1>
            <p className="login-subtitle">{t(step === 'request' ? 'forgot.requestHint' : 'forgot.sentInfo')}</p>
          </div>

          {step === 'request' && (
            <form className="login-card-form" onSubmit={handleRequest} noValidate>
              <div className="field">
                <label htmlFor="forgot-identifier">{t('login.identifier')}</label>
                <div className="field-input">
                  <span className="field-icon">
                    <Icon name="user" />
                  </span>
                  <input
                    id="forgot-identifier"
                    type="text"
                    autoComplete="username"
                    placeholder={t('login.identifierPlaceholder')}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
              {error && (
                <div className="login-error" role="alert">
                  {t(error)}
                </div>
              )}
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? t('forgot.sending') : t('forgot.send')}
              </button>
            </form>
          )}

          {step === 'reset' && (
            <form className="login-card-form" onSubmit={handleReset} noValidate>
              <div className="field">
                <label htmlFor="forgot-otp">{t('forgot.otp')}</label>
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
                    placeholder={t('forgot.otpPlaceholder')}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="forgot-password">{t('forgot.newPassword')}</label>
                <div className="field-input">
                  <span className="field-icon">
                    <Icon name="lock" />
                  </span>
                  <input
                    id="forgot-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="forgot-confirm">{t('forgot.confirmPassword')}</label>
                <div className="field-input">
                  <span className="field-icon">
                    <Icon name="lock" />
                  </span>
                  <input
                    id="forgot-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
              <div className="login-subtitle">{t('forgot.passwordRule')}</div>
              {error && (
                <div className="login-error" role="alert">
                  {t(error)}
                </div>
              )}
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? t('forgot.submitting') : t('forgot.submit')}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={submitting || secondsLeft > 0}
                onClick={() => void sendCode()}
              >
                {secondsLeft > 0 ? `${t('forgot.resendIn')} ${secondsLeft}s` : t('forgot.resend')}
              </button>
            </form>
          )}

          {step === 'done' && <div className="login-info">{t('forgot.done')}</div>}

          <Link to="/login" className={step === 'done' ? 'btn-primary' : 'btn-secondary'}>
            {t('common.backToLogin')}
          </Link>
        </div>
      </section>
    </div>
  )
}
