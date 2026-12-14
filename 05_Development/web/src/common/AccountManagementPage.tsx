import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchAccount, listAccounts, createAccount, setAccountLocked, updateAccount } from '../api/common/accounts'
import { normalizeSearch } from '../app/header-search'
import { useAuth } from '../app/auth-context'
import { Modal } from '../components/Modal'
import { errorMessage, useI18n } from '../i18n/context'
import { Avatar, Chip, IconPlus, IconSearch } from '../staff/StaffUi'
import type { AccountInput, AccountStatus, AccountSummary, CreatedAccount } from '../types/account'
import type { Role } from '../types/auth'
import { AccountForm } from './AccountForm'
import { EMPTY_FORM, MANAGED_ROLES, formFromDetail, type FormState } from './accountFields'
import '../css/staff.css'

type Panel =
  | { kind: 'none' }
  | { kind: 'create' }
  | { kind: 'edit'; userId: number; role: Role; form: FormState }
  | { kind: 'created'; created: CreatedAccount }

/**
 * UC-06 Manage Staff Accounts (Administrator) and UC-64 Manage Employee Accounts (Staff): list with filters,
 * create, edit, lock and unlock. Accounts are locked, never deleted.
 */
export function AccountManagementPage() {
  const { user } = useAuth()
  const { t } = useI18n()
  // The web header has no search box on this branch, so the page has its own.
  const [query, setQuery] = useState('')
  const managerRole = user?.role ?? 'STAFF'
  const roles = MANAGED_ROLES[managerRole] ?? []

  const [accounts, setAccounts] = useState<AccountSummary[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [roleFilter, setRoleFilter] = useState<Role | 'ALL'>('ALL')
  const [statusFilter, setStatusFilter] = useState<AccountStatus | 'ALL'>('ALL')
  const [panel, setPanel] = useState<Panel>({ kind: 'none' })
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const reload = useCallback(async () => {
    try {
      setAccounts(await listAccounts(managerRole))
      setLoadError(null)
    } catch (err) {
      setLoadError(errorMessage(t, err))
    }
  }, [managerRole, t])

  useEffect(() => {
    void reload()
  }, [reload])

  const shown = useMemo(() => {
    const text = normalizeSearch(query)
    return accounts.filter(
      (a) =>
        (roleFilter === 'ALL' || a.role === roleFilter) &&
        (statusFilter === 'ALL' || a.status === statusFilter) &&
        (!text || normalizeSearch(`${a.fullName} ${a.phone} ${a.email ?? ''}`).includes(text)),
    )
  }, [accounts, roleFilter, statusFilter, query])

  const startEdit = async (account: AccountSummary) => {
    setMessage(null)
    try {
      const detail = await fetchAccount(managerRole, account.userId)
      setPanel({ kind: 'edit', userId: account.userId, role: account.role, form: formFromDetail(detail) })
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(t, err) })
    }
  }

  const handleSubmit = async (input: AccountInput) => {
    if (panel.kind === 'edit') {
      await updateAccount(managerRole, panel.userId, input)
      setMessage({ ok: true, text: t('account.saved') })
      setPanel({ kind: 'none' })
    } else {
      const created = await createAccount(managerRole, input)
      setCopied(false)
      setPanel({ kind: 'created', created })
    }
    await reload()
  }

  const toggleLock = async (account: AccountSummary) => {
    const lock = account.status === 'Active'
    if (lock && !window.confirm(t('account.confirmLock'))) return
    try {
      await setAccountLocked(managerRole, account.userId, lock)
      setMessage({ ok: true, text: t(lock ? 'account.locked' : 'account.unlocked') })
      await reload()
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(t, err) })
    }
  }

  const copyPassword = async (password: string) => {
    try {
      await navigator.clipboard.writeText(password)
      setCopied(true)
    } catch {
      // The password is on the screen; the user can select and copy it by hand.
    }
  }

  return (
    <div className="st-page">
      <div className="st-toolbar">
        <div className="st-search">
          <IconSearch size={16} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder={t('account.search')} />
        </div>
        {roles.length > 1 && (
          <div className="st-filters">
            <button type="button" className={roleFilter === 'ALL' ? 'st-pill st-pill--on' : 'st-pill'}
              onClick={() => setRoleFilter('ALL')}>{t('account.filter.allRoles')}</button>
            {roles.map((r) => (
              <button key={r} type="button" className={roleFilter === r ? 'st-pill st-pill--on' : 'st-pill'}
                onClick={() => setRoleFilter(r)}>{t(`role.${r as 'DOCTOR'}`)}</button>
            ))}
          </div>
        )}
        <div className="st-filters">
          {(['ALL', 'Active', 'Locked'] as const).map((s) => (
            <button key={s} type="button" className={statusFilter === s ? 'st-pill st-pill--on' : 'st-pill'}
              onClick={() => setStatusFilter(s)}>
              {s === 'ALL' ? t('account.filter.allStatus') : t(`account.status.${s}`)}
            </button>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        <button type="button" className="st-btn" onClick={() => { setMessage(null); setPanel({ kind: 'create' }) }}>
          <IconPlus /> {t('account.create')}
        </button>
      </div>

      {message && <div className={message.ok ? 'st-msg st-msg--ok' : 'st-msg st-msg--err'}>{message.text}</div>}
      {loadError && <div className="st-msg st-msg--err">{t('account.loadFailed')} {loadError}</div>}

      <div className="st-card st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>{t('account.col.name')}</th>
              <th>{t('account.col.phone')}</th>
              <th>{t('account.col.email')}</th>
              <th>{t('profile.cccd')}</th>
              <th>{t('account.col.role')}</th>
              <th>{t('account.col.status')}</th>
              <th>{t('account.col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr><td colSpan={7} className="st-empty">{t('account.empty')}</td></tr>
            )}
            {shown.map((a) => (
              <tr key={a.userId}>
                <td><span className="st-patient"><Avatar name={a.fullName} /><strong>{a.fullName}</strong></span></td>
                <td>{a.phone}</td>
                <td>{a.email ?? '—'}</td>
                <td>{a.cccd}</td>
                <td>{t(`role.${a.role as 'DOCTOR'}`)}</td>
                <td>
                  <Chip tone={a.status === 'Active' ? 'green' : 'grey'}>{t(`account.status.${a.status}`)}</Chip>
                </td>
                <td>
                  <button type="button" className="st-link" onClick={() => void startEdit(a)}>{t('account.edit')}</button>
                  {' · '}
                  <button type="button" className="st-link" onClick={() => void toggleLock(a)}>
                    {t(a.status === 'Active' ? 'account.lock' : 'account.unlock')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {panel.kind === 'create' && (
        <Modal title={t('account.formCreate')} onClose={() => setPanel({ kind: 'none' })} closeOnBackdrop={false}>
          <AccountForm key="create" roles={roles} editingRole={null} initial={EMPTY_FORM}
            onSubmit={handleSubmit} onCancel={() => setPanel({ kind: 'none' })} />
        </Modal>
      )}
      {panel.kind === 'edit' && (
        <Modal title={t('account.formEdit')} onClose={() => setPanel({ kind: 'none' })} closeOnBackdrop={false}>
          <AccountForm key={`edit-${panel.userId}`} roles={roles} editingRole={panel.role} initial={panel.form}
            onSubmit={handleSubmit} onCancel={() => setPanel({ kind: 'none' })} />
        </Modal>
      )}
      {panel.kind === 'created' && (
        <Modal title={t('account.createdTitle')} onClose={() => setPanel({ kind: 'none' })}>
          <div>
            {t('account.createdName')} <strong>{panel.created.account.account.fullName}</strong>
            {' '}({panel.created.account.account.phone})
          </div>
          <div className="st-field">
            <label htmlFor="acc-temp">{t('account.tempPassword')}</label>
            <input id="acc-temp" className="st-input" readOnly value={panel.created.temporaryPassword}
              style={{ fontFamily: 'monospace', fontSize: 16 }} />
          </div>
          <div className="st-msg st-msg--err">{t('account.tempPasswordNote')}</div>
          <div className="st-dialog-actions">
            <button type="button" className="st-dialog-cancel"
              onClick={() => void copyPassword(panel.created.temporaryPassword)}>
              {t(copied ? 'account.copied' : 'account.copy')}
            </button>
            <button type="button" className="st-dialog-ok" onClick={() => setPanel({ kind: 'none' })}>
              {t('account.close')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
