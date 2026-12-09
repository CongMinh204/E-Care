import { Link } from 'react-router-dom'
import { useI18n } from '../i18n/context'
import '../css/LoginPage.css'

/** UC-03 Reset Password (mock-up Web_QuenMatKhau). Not built yet. */
export function ForgotPasswordPage() {
  const { t } = useI18n()
  return (
    <div className="login">
      <section className="login-panel">
        <div className="login-card">
          <h1 className="login-title">{t('page.forgot.title')}</h1>
          <p className="login-subtitle">{t('common.comingSoon')}</p>
          <Link to="/login" className="btn-secondary">
            {t('common.backToLogin')}
          </Link>
        </div>
      </section>
    </div>
  )
}
