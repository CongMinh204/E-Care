import { useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { NotificationBell } from '../../common/NotificationBell'
import { Icon } from '../../components/Icon'
import { useI18n } from '../../i18n/context'
import type { MessageKey } from '../../i18n/vi'
import { useAuth } from '../auth-context'
import { HeaderSearchContext } from '../header-search'
import { MENUS, isWebRole } from '../menus'
import '../../css/WebLayout.css'

/** Initials of the last two words of a name: "Trần Minh Quân" -> "MQ". */
function initials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean)
  return words
    .slice(-2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

/** Shell of every web screen after login: sidebar (menu of the role, user card, logout) and header. */
export function WebLayout() {
  const { user, logout } = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  // The search text belongs to one screen: opening another screen starts with an empty box.
  const [search, setSearch] = useState({ path: location.pathname, query: '' })
  const query = search.path === location.pathname ? search.query : ''
  const searchValue = useMemo(
    () => ({ query, setQuery: (next: string) => setSearch({ path: location.pathname, query: next }) }),
    [query, location.pathname],
  )

  if (!user || !isWebRole(user.role)) return null
  const menu = MENUS[user.role]

  // A sub page (e.g. /doctor/appointments/12) takes the title of its menu item,
  // except patient detail routes which have their own header title.
  const current = menu.find(
    (item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`),
  )
  const isDoctorPatientDetail = /^\/doctor\/patients\/[^/]+/.test(location.pathname)
  const isStaffPatientDetail = /^\/staff\/patients\/[^/]+/.test(location.pathname)
  const titleKey: MessageKey = isDoctorPatientDetail
    ? 'page.doctor.patientDetail.title'
    : isStaffPatientDetail
      ? 'page.staff.patientDetail.title'
      : current
        ? (current.titleKey ?? current.labelKey)
        : 'common.profile'
  const subtitleKey: MessageKey | undefined = isDoctorPatientDetail
    ? 'page.doctor.patientDetail.subtitle'
    : isStaffPatientDetail
      ? 'page.staff.patientDetail.subtitle'
      : current?.subtitleKey
  const displayName = user.role === 'DOCTOR' ? `${t('role.doctorPrefix')} ${user.fullName}` : user.fullName

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="layout">
      <aside className="layout-sidebar">
        <div className="layout-brand">
          <span className="layout-brand-icon">
            <Icon name="heart" size={19} />
          </span>
          <span className="layout-brand-name">{t('app.name')}</span>
        </div>

        <nav className="layout-nav">
          {menu.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => (isActive ? 'layout-nav-item active' : 'layout-nav-item')}
            >
              <Icon name={item.icon} />
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>

        <NavLink to="/profile" className="layout-user">
          <span className="layout-avatar">{initials(user.fullName)}</span>
          <span className="layout-user-text">
            <span className="layout-user-name">{displayName}</span>
            <span className="layout-user-role">{t(`role.${user.role}`)}</span>
          </span>
        </NavLink>
        <button type="button" className="layout-logout" onClick={handleLogout}>
          <Icon name="logout" size={18} />
          {t('common.logout')}
        </button>
      </aside>

      <div className="layout-main">
        <header className="layout-header">
          <div className="layout-header-title">
            <h1>{t(titleKey)}</h1>
            {subtitleKey && <div className="layout-subtitle">{t(subtitleKey)}</div>}
          </div>
          <div className="layout-header-tools">
            <label className="layout-search">
              <Icon name="search" size={16} />
              <input
                type="search"
                value={query}
                placeholder={t('common.searchPlaceholder')}
                aria-label={t('common.search')}
                onChange={(e) => searchValue.setQuery(e.target.value)}
              />
            </label>
            <NotificationBell />
          </div>
        </header>
        <main className="layout-content">
          <HeaderSearchContext.Provider value={searchValue}>
            <Outlet />
          </HeaderSearchContext.Provider>
        </main>
      </div>
    </div>
  )
}
