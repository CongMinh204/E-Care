import type { StatCase, StatCategoryKey } from '../api/admin/statistics'
import { actionLabel, roleLabel } from './auditLogLabels'

const pad2 = (n: number) => String(n).padStart(2, '0')

/** yyyy-mm-dd of a day (local time), n days before today. */
export function isoDaysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** yyyy-mm-dd of the first day of this month. */
export function isoMonthStart(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`
}

/** dd/mm/yyyy from yyyy-mm-dd. */
export function showDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export function showClock(iso: string): string {
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function showDay(iso: string): string {
  const d = new Date(iso)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`
}

const lower = (text: string) => text.toLowerCase()

/** "Hoàng Thị Nga (nhân viên)", or "0900***001 (không có tài khoản)". */
export function subjectLine(c: StatCase): string {
  const name = c.subjectName ?? 'một tài khoản'
  if (c.category === 'PASSWORD_GUESSING' && !c.knownAccount) return `${name} (không có tài khoản)`
  return c.subjectRole ? `${name} (${lower(roleLabel(c.subjectRole))})` : name
}

const lockVerb = (c: StatCase) => (c.action === 'ACCOUNT_UNLOCK' ? 'mở khóa' : 'khóa')

/** The bold line of a row: who or what the case is about. */
export function whoLine(c: StatCase): string {
  switch (c.category) {
    case 'PASSWORD_GUESSING': return subjectLine(c)
    case 'IP_MANY_ACCOUNTS': return `IP ${c.ip ?? ''}`.trim()
    default: return c.actorName ?? 'Không rõ'
  }
}

/** The grey line under it: what happened. */
export function eventLine(c: StatCase): string {
  switch (c.category) {
    case 'PASSWORD_GUESSING':
      return c.loggedInAfter
        ? `${c.count} lần sai, sau đó đăng nhập được`
        : `${c.count} lần sai trong ${c.windowMinutes} phút`
    case 'IP_MANY_ACCOUNTS':
      return `${c.distinctAccounts} tài khoản, ${c.count} lần sai`
    case 'ACCOUNT_LOCK_CHANGE':
      return `${lockVerb(c)} tài khoản ${subjectLine(c)}`
    case 'PASSWORD_RESET':
      return `đặt lại mật khẩu của ${subjectLine(c)}`
    default:
      return `đổi bác sĩ phụ trách của ${c.patientLabel ?? 'một bệnh nhân'}`
  }
}

/** The headline of the detail panel. */
export function caseTitle(c: StatCase): string {
  switch (c.category) {
    case 'PASSWORD_GUESSING': return `${subjectLine(c)}: ${c.count} lần sai trong ${c.windowMinutes} phút`
    case 'IP_MANY_ACCOUNTS': return `IP ${c.ip}: thử ${c.distinctAccounts} tài khoản trong ${c.windowMinutes} phút`
    default: return `${whoLine(c)} ${eventLine(c)}`
  }
}

/** One sentence that explains the sign. */
export function caseDescription(c: StatCase): string {
  switch (c.category) {
    case 'PASSWORD_GUESSING':
      if (!c.knownAccount) {
        return `Một tên đăng nhập không có tài khoản bị thử ${c.count} lần trong ${c.windowMinutes} phút.`
      }
      return `Một tài khoản bị nhập sai mật khẩu ${c.count} lần trong ${c.windowMinutes} phút.`
        + (c.loggedInAfter ? ' Sau đó có một lần đăng nhập thành công.' : '')
    case 'IP_MANY_ACCOUNTS':
      return 'Một địa chỉ IP nhập sai mật khẩu của nhiều tài khoản khác nhau.'
    case 'ACCOUNT_LOCK_CHANGE':
      return c.action === 'ACCOUNT_UNLOCK' ? 'Một tài khoản được mở khóa.' : 'Một tài khoản bị khóa.'
    case 'PASSWORD_RESET':
      return 'Mật khẩu của một tài khoản được đặt lại về mật khẩu mặc định.'
    default:
      return 'Bác sĩ phụ trách của một bệnh nhân được thay đổi.'
  }
}

/** The "Đối tượng" row of the detail panel. */
export function objectLine(c: StatCase): string {
  switch (c.category) {
    case 'IP_MANY_ACCOUNTS': return `Địa chỉ IP ${c.ip ?? ''}`.trim()
    case 'DOCTOR_CHANGE': return c.patientLabel ?? 'Một bệnh nhân'
    default: return subjectLine(c)
  }
}

/** The "Hành động" row of the detail panel: the code and how many times for the failed-login signs. */
export function actionLine(c: StatCase): string {
  return (c.category === 'PASSWORD_GUESSING' || c.category === 'IP_MANY_ACCOUNTS') && c.logText
    ? c.logText
    : actionLabel(c.action)
}

/** The "Sự việc" row of the detail panel. */
export function incidentLine(c: StatCase): string {
  switch (c.category) {
    case 'PASSWORD_GUESSING': return `${c.count} lần sai trong ${c.windowMinutes} phút`
    case 'IP_MANY_ACCOUNTS': return `${c.distinctAccounts} tài khoản khác nhau trong ${c.windowMinutes} phút`
    default: return actionLabel(c.action)
  }
}

/** The patient code of "BN000016 · Cong minh" (the audit log finds a patient by its code). */
function patientCode(label: string | null): string | null {
  return label ? label.split(' · ')[0] : null
}

/** The audit log screen filtered to the entries behind a case. */
export function auditLogLink(c: StatCase, from: string, to: string): string {
  const q = new URLSearchParams()
  q.set('action', c.action)
  q.set('from', from)
  q.set('to', to)
  if (c.category === 'IP_MANY_ACCOUNTS' || (c.category === 'PASSWORD_GUESSING' && c.accountId === null)) {
    if (c.ip) q.set('ip', c.ip)
  } else if (c.category === 'DOCTOR_CHANGE') {
    const code = patientCode(c.patientLabel)
    if (code) q.set('patient', code)
  } else if (c.accountId !== null) {
    q.set('accountId', String(c.accountId))
  }
  return `/admin/audit-log?${q.toString()}`
}

/** The accounts screen searching the account of a case; null when there is none the Administrator can see. */
export function accountLink(c: StatCase): string | null {
  if (c.accountId === null || !c.subjectPhone || c.subjectRole === 'ADMINISTRATOR') return null
  return `/admin/accounts?q=${encodeURIComponent(c.subjectPhone)}`
}

export const CATEGORY_ORDER: StatCategoryKey[] = [
  'PASSWORD_GUESSING', 'IP_MANY_ACCOUNTS', 'ACCOUNT_LOCK_CHANGE', 'PASSWORD_RESET', 'DOCTOR_CHANGE',
]
