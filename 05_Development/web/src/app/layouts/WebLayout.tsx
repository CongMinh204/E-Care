import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { fetchProfile } from '../../api/common/auth'
import { initials } from '../../common/initials'
import { NotificationBell } from '../../common/NotificationBell'
import { Icon } from '../../components/Icon'
import { useI18n } from '../../i18n/context'
import type { MessageKey } from '../../i18n/vi'
import { useAuth } from '../auth-context'
import { HeaderSearchContext } from '../header-search'
import { MENUS, isWebRole } from '../menus'
import '../../css/WebLayout.css'

/** What a page gets from `useOutletContext`: sets a title that depends on loaded data (e.g. a doctor's name). */
export interface HeaderContext {
  setHeaderTitle: (title: string) => void
  /** Slot in the header where the doctor patient list puts its tools (null on other pages). */
  patientTools: HTMLDivElement | null
}

/** Shell of every web screen after login: sidebar (menu of the role, user card, logout) and header. */
export function WebLayout() {
  const { user, logout } = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  const isPatientList = location.pathname === '/doctor/patients'
  const [patientTools, setPatientTools] = useState<HTMLDivElement | null>(null)
  const navigate = useNavigate()
  // Title set by the current page; only valid for the path it was set on.
  const [custom, setCustom] = useState<{ path: string; title: string } | null>(null)
  const path = location.pathname
  const setHeaderTitle = useCallback((title: string) => setCustom({ path, title }), [path])
  // Department (Doctor.specialty) and room shown on a doctor's card; the login answer does not carry them.
  const [doctorInfo, setDoctorInfo] = useState<{ department: string; room: string } | null>(null)
  const isDoctor = user?.role === 'DOCTOR'
  // Doctor and Staff have the green profile block at the top of the sidebar.
  const hasCard = isDoctor || user?.role === 'STAFF'
  useEffect(() => {
    if (!isDoctor) return
    let active = true
    fetchProfile()
      .then((profile) => {
        if (active && profile.doctor) {
          setDoctorInfo({ department: profile.doctor.specialty, room: profile.doctor.room })
        }
      })
      .catch(() => {
        // Not essential: the card then shows only the role.
      })
    return () => {
      active = false
    }
  }, [isDoctor])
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
  // Detail of a doctor report: back button, small parent name above a title with the doctor's name (ST_BaoCaoBacSiChiTiet).
  const isDoctorReportDetail = /^\/staff\/doctor-reports\/[^/]+/.test(location.pathname)
  const customTitle = custom?.path === location.pathname ? custom.title : ''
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

        {hasCard && (
          // Profile block at the top of the sidebar: who is signed in; a doctor also has department and room.
          <NavLink to="/profile" className={isDoctor ? 'layout-doctor' : 'layout-doctor layout-doctor--staff'}>
            <span className="layout-doctor-avatar">{initials(user.fullName)}</span>
            <span className="layout-doctor-name">{displayName}</span>
            <span className="layout-doctor-chip">
              <Icon name={isDoctor ? 'stethoscope' : 'user'} size={13} />
              {t(`role.${user.role}`)}
              {isDoctor && doctorInfo?.department && ` · ${doctorInfo.department}`}
            </span>
            {isDoctor && doctorInfo?.room && (
              <span className="layout-doctor-room">{t('role.doctorRoom').replace('{s}', doctorInfo.room)}</span>
            )}
          </NavLink>
        )}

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

        {!hasCard && (
          <NavLink to="/profile" className="layout-user">
            <span className="layout-avatar">{initials(user.fullName)}</span>
            <span className="layout-user-text">
              <span className="layout-user-name">{displayName}</span>
              <span className="layout-user-role">{t(`role.${user.role}`)}</span>
            </span>
          </NavLink>
        )}
        <button type="button" className="layout-logout" onClick={handleLogout}>
          <Icon name="logout" size={18} />
          {t('common.logout')}
        </button>
      </aside>

      <div className="layout-main">
        <header className="layout-header">
          {isDoctorReportDetail && (
            <button
              type="button"
              className="layout-back"
              aria-label={t('common.back')}
              onClick={() => navigate('/staff/doctor-reports')}
            >
              <Icon name="back" size={20} />
            </button>
          )}
          <div className="layout-header-title">
            {isDoctorReportDetail ? (
              <>
                <div className="layout-eyebrow">{t('menu.staff.doctorReports')}</div>
                <h1>{customTitle || '\u00a0'}</h1>
              </>
            ) : (
              <>
                <h1>{t(titleKey)}</h1>
                {subtitleKey && !isPatientList && <div className="layout-subtitle">{t(subtitleKey)}</div>}
              </>
            )}
          </div>
          <div className="layout-header-tools">
            {isPatientList && <div className="ag-tools" ref={setPatientTools} />}
            <NotificationBell />
          </div>
        </header>
        <main className="layout-content">
          <HeaderSearchContext.Provider value={searchValue}>
            <Outlet context={{ setHeaderTitle, patientTools } satisfies HeaderContext} />
          </HeaderSearchContext.Provider>
        </main>
      </div>
    </div>
  )
}
