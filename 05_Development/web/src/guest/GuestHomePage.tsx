import { Link } from 'react-router-dom'
import { Icon, type IconName } from '../components/Icon'
import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import '../css/GuestHomePage.css'

interface Service {
  icon: IconName
  tone: string
  title: MessageKey
  text: MessageKey
}

const SERVICES: Service[] = [
  { icon: 'activity', tone: 'gh-tone-red', title: 'guest.services.vitals.title', text: 'guest.services.vitals.text' },
  { icon: 'pill', tone: 'gh-tone-amber', title: 'guest.services.medicine.title', text: 'guest.services.medicine.text' },
  { icon: 'calendar', tone: 'gh-tone-purple', title: 'guest.services.booking.title', text: 'guest.services.booking.text' },
  { icon: 'heart', tone: 'gh-tone-teal', title: 'guest.services.home.title', text: 'guest.services.home.text' },
]

const STEPS: { title: MessageKey; text: MessageKey }[] = [
  { title: 'guest.how.step1.title', text: 'guest.how.step1.text' },
  { title: 'guest.how.step2.title', text: 'guest.how.step2.text' },
  { title: 'guest.how.step3.title', text: 'guest.how.step3.text' },
]

/**
 * Home page of a visitor who is not logged in (mock-up Guest_TrangChu).
 * There is no register button: accounts are created in the mobile app (see CLAUDE.md).
 */
export function GuestHomePage() {
  const { t } = useI18n()

  return (
    <div className="gh">
      <header className="gh-header">
        <div className="gh-brand">
          <span className="gh-brand-icon">
            <Icon name="heart" />
          </span>
          {t('app.name')}
        </div>
        <nav className="gh-nav">
          <a href="#dichvu">{t('guest.nav.services')}</a>
          <a href="#hoatdong">{t('guest.nav.how')}</a>
          <a href="#doingu">{t('guest.nav.team')}</a>
        </nav>
        <Link to="/login" className="gh-btn">
          {t('guest.login')}
        </Link>
      </header>

      <section className="gh-hero">
        <div className="gh-hero-text">
          <span className="gh-badge">{t('guest.badge')}</span>
          <h1>{t('guest.heroTitle')}</h1>
          <p>{t('guest.heroText')}</p>
          <Link to="/login" className="gh-btn gh-btn--big">
            {t('guest.login')}
          </Link>
        </div>

        <div className="gh-demo-wrap" aria-hidden="true">
          <div className="gh-card gh-demo">
            <div className="gh-row">
              <div className="gh-person">
                <span className="gh-avatar">NL</span>
                <div>
                  <strong>{t('guest.demo.name')}</strong>
                  <div className="gh-small">{t('guest.demo.measured')}</div>
                </div>
              </div>
              <span className="gh-pill gh-pill--green">{t('guest.demo.normal')}</span>
            </div>
            <div className="gh-metrics">
              <div className="gh-metric gh-metric--red">
                <div className="gh-metric-label">{t('guest.demo.heartRate')}</div>
                <div className="gh-metric-value">
                  78 <small>bpm</small>
                </div>
              </div>
              <div className="gh-metric gh-metric--teal">
                <div className="gh-metric-label">SpO₂</div>
                <div className="gh-metric-value">
                  97 <small>%</small>
                </div>
              </div>
            </div>
            <div className="gh-divider" />
            <div className="gh-row">
              <div className="gh-person">
                <span className="gh-med-icon">
                  <Icon name="pill" size={19} />
                </span>
                <div>
                  <strong>{t('guest.demo.medicine')}</strong>
                  <div className="gh-small">{t('guest.demo.medicineTime')}</div>
                </div>
              </div>
              <span className="gh-pill gh-pill--amber">{t('guest.demo.waiting')}</span>
            </div>
          </div>
        </div>
      </section>

      <section id="dichvu" className="gh-section gh-section--soft">
        <h2>{t('guest.services.title')}</h2>
        <div className="gh-section-sub">{t('guest.services.subtitle')}</div>
        <div className="gh-grid4">
          {SERVICES.map((service) => (
            <div key={service.title} className="gh-card gh-service">
              <span className={`gh-service-icon ${service.tone}`}>
                <Icon name={service.icon} size={28} />
              </span>
              <h3>{t(service.title)}</h3>
              <div className="gh-service-text">{t(service.text)}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="hoatdong" className="gh-section">
        <h2>{t('guest.how.title')}</h2>
        <div className="gh-steps">
          {STEPS.map((step, index) => (
            <div key={step.title} className="gh-step">
              <span className="gh-step-no">{index + 1}</span>
              <div>
                <h3>{t(step.title)}</h3>
                <div className="gh-service-text">{t(step.text)}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="doingu" className="gh-section gh-section--soft">
        <h2>{t('guest.team.title')}</h2>
        <div className="gh-team">
          <div className="gh-card gh-doctor">
            <span className="gh-avatar gh-avatar--big">BS</span>
            <div>
              <div className="gh-doctor-name">{t('guest.team.doctor1.name')}</div>
              <div className="gh-doctor-specialty">{t('guest.team.doctor1.specialty')}</div>
            </div>
          </div>
        </div>
      </section>

      <footer className="gh-footer">
        <div className="gh-footer-name">{t('app.name')}</div>
        {t('guest.badge')}
      </footer>
    </div>
  )
}
