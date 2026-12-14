import { useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { errorMessage, useI18n } from '../i18n/context'
import type { AccountInput } from '../types/account'
import type { Role } from '../types/auth'
import { EMPTY_FORM, ROLE_FIELDS, inputFromForm, isFormComplete, type FormState } from './accountFields'

interface Props {
  /** Roles that can be chosen when creating; one role means it is fixed. */
  roles: Role[]
  /** Set when editing: the role is fixed. */
  editingRole: Role | null
  initial: FormState
  onSubmit: (input: AccountInput) => Promise<void>
  onCancel: () => void
}

/** Form to create (UC-06, UC-64) or edit an account. Shows the fields of the chosen role. */
export function AccountForm({ roles, editingRole, initial, onSubmit, onCancel }: Props) {
  const { t } = useI18n()
  const [role, setRole] = useState<Role>(editingRole ?? roles[0])
  const [form, setForm] = useState<FormState>(initial ?? EMPTY_FORM)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = (key: keyof FormState, value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    setError(null)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!isFormComplete(role, form)) {
      setError(t('account.required'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSubmit(inputFromForm(role, form))
    } catch (err) {
      setError(errorMessage(t, err))
      setSaving(false)
    }
  }

  return (
    <form className="st-dialog-form" onSubmit={handleSubmit} noValidate>
      <div className="st-dialog-grid">
      <div className="st-field">
        <label htmlFor="acc-role">{t('account.role')}</label>
        {roles.length > 1 && !editingRole ? (
          <select id="acc-role" className="st-input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r} value={r}>{t(`role.${r as 'DOCTOR'}`)}</option>
            ))}
          </select>
        ) : (
          <>
            <input id="acc-role" className="st-input" value={t(`role.${role as 'DOCTOR'}`)} readOnly />
            {editingRole && <span className="st-muted">{t('account.roleFixed')}</span>}
          </>
        )}
      </div>

      <TextField id="acc-name" label={t('profile.fullName')} value={form.fullName} onChange={(v) => set('fullName', v)} />
      <TextField id="acc-phone" label={t('profile.phone')} value={form.phone} onChange={(v) => set('phone', v)} />
      <TextField id="acc-email" label={t('profile.email')} value={form.email} onChange={(v) => set('email', v)} />
      <TextField id="acc-cccd" label={t('profile.cccd')} value={form.cccd} onChange={(v) => set('cccd', v.replace(/\D/g, '').slice(0, 12))} />

      {(ROLE_FIELDS[role] ?? []).map((field) => {
        const label = field.required ? t(field.labelKey) : `${t(field.labelKey)} ${t('account.optional')}`
        return field.kind === 'textarea' ? (
          <div className="st-field st-field--wide" key={`${role}-${field.key}`}>
            <label htmlFor={`acc-${field.key}`}>{label}</label>
            <textarea id={`acc-${field.key}`} className="st-input st-textarea" rows={3}
              value={form[field.key]} onChange={(e) => set(field.key, e.target.value)} />
          </div>
        ) : (
          <TextField key={`${role}-${field.key}`} id={`acc-${field.key}`} label={label} value={form[field.key]}
            type={field.kind === 'number' ? 'number' : 'text'} onChange={(v) => set(field.key, v)} />
        )
      })}
      </div>

      {error && <div className="st-msg st-msg--err" role="alert">{error}</div>}

      <div className="st-dialog-actions">
        <button type="button" className="st-dialog-cancel" onClick={onCancel} disabled={saving}>
          {t('account.cancel')}
        </button>
        <button type="submit" className="st-dialog-ok" disabled={saving}>
          <Icon name="tick" size={18} />
          {t(saving ? 'account.saving' : 'account.save')}
        </button>
      </div>
    </form>
  )
}

function TextField(props: { id: string; label: string; value: string; type?: string; onChange: (value: string) => void }) {
  return (
    <div className="st-field">
      <label htmlFor={props.id}>{props.label}</label>
      <input id={props.id} className="st-input" type={props.type ?? 'text'} value={props.value}
        min={props.type === 'number' ? 0 : undefined} onChange={(e) => props.onChange(e.target.value)} />
    </div>
  )
}
