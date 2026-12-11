import { useEffect, useState, type FormEvent } from 'react'
import { fetchProfile } from '../api/common/auth'
import { ApiError } from '../api/client'
import { useAuth } from '../app/auth-context'
import { isWebRole } from '../app/menus'
import { Icon } from '../components/Icon'
import { errorKey, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { DoctorDetails, StaffDetails } from '../types/auth'
import '../css/ProfilePage.css'
import { initials } from './initials'

const MAX_NAME_LENGTH = 150
const MAX_BIO_LENGTH = 1000

/** UC-05 Update Personal Profile (screen User Profile): the full name can be changed, phone and email are read-only. */
export function ProfilePage() {
  const { user, updateProfile } = useAuth()
  const { t } = useI18n()
  // `name` is what is typed; the saved name is user.fullName.
  const [name, setName] = useState(user?.fullName ?? '')
  // Details of the role's own table, and the saved bio (a Doctor may change the bio).
  const [doctor, setDoctor] = useState<DoctorDetails | null>(null)
  const [staff, setStaff] = useState<StaffDetails | null>(null)
  const [bio, setBio] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)
  const [saved, setSaved] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchProfile()
      .then((profile) => {
        if (cancelled) return
        setDoctor(profile.doctor)
        setStaff(profile.staff)
        setBio(profile.doctor?.bio ?? '')
      })
      .catch(() => {
        // The basic fields still work without the role details.
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!user || !isWebRole(user.role)) return null

  const savedBio = doctor?.bio ?? ''
  const changed = name !== user.fullName || (doctor !== null && bio !== savedBio)

  const handleChange = (value: string) => {
    setName(value)
    setError(null)
    setSaved(false)
  }

  const handleBioChange = (value: string) => {
    setBio(value)
    setError(null)
    setSaved(false)
  }

  const handleCancel = () => {
    setName(user.fullName)
    setBio(savedBio)
    setError(null)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const clean = name.trim()
    if (!clean) {
      setError('profile.nameEmpty')
      return
    }
    if (clean.length > MAX_NAME_LENGTH) {
      setError('profile.nameTooLong')
      return
    }
    if (bio.length > MAX_BIO_LENGTH) {
      setError('profile.bioTooLong')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const result = await updateProfile(clean, doctor ? bio : undefined)
      setName(result.user.fullName)
      setDoctor(result.doctor)
      setBio(result.doctor?.bio ?? '')
      setSaved(true)
    } catch (e) {
      setError(e instanceof ApiError ? errorKey(e.code) : 'error.UNKNOWN')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="card profile-card" onSubmit={handleSubmit} noValidate>
      <div className="profile-head">
        <span className="profile-avatar">{initials(user.fullName)}</span>
        <div>
          <div className="profile-name">{user.fullName}</div>
          <div className="profile-role">{t(`role.${user.role}`)}</div>
        </div>
      </div>

      <div className="field">
        <label htmlFor="profile-name">{t('profile.fullName')}</label>
        <div className="field-input">
          <span className="field-icon">
            <Icon name="user" />
          </span>
          <input
            id="profile-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => handleChange(e.target.value)}
            disabled={submitting}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="profile-phone">{t('profile.phone')}</label>
        <div className="field-input">
          <span className="field-icon">
            <Icon name="lock" />
          </span>
          <input id="profile-phone" type="text" value={user.phone} readOnly />
        </div>
        <span className="profile-note">{t('profile.contactStaff')}</span>
      </div>

      <div className="field">
        <label htmlFor="profile-email">{t('profile.email')}</label>
        <div className="field-input">
          <span className="field-icon">
            <Icon name="lock" />
          </span>
          <input id="profile-email" type="text" value={user.email || t('profile.noEmail')} readOnly />
        </div>
        <span className="profile-note">{t('profile.contactStaff')}</span>
      </div>

      <div className="field">
        <label htmlFor="profile-cccd">{t('profile.cccd')}</label>
        <div className="field-input">
          <span className="field-icon">
            <Icon name="lock" />
          </span>
          <input id="profile-cccd" type="text" value={user.cccd} readOnly disabled />
        </div>
        <span className="profile-note">{t('profile.contactStaff')}</span>
      </div>

      {doctor && (
        <>
          <div className="profile-section">{t('profile.roleInfo')}</div>
          <ReadOnlyField label={t('profile.specialty')} value={doctor.specialty} />
          <ReadOnlyField label={t('profile.licenseNumber')} value={doctor.licenseNumber} />
          <ReadOnlyField label={t('profile.qualification')} value={doctor.qualification} />
          <ReadOnlyField label={t('profile.experience')} value={String(doctor.yearsOfExperience)} />
          <ReadOnlyField label={t('profile.room')} value={doctor.room} />
          <span className="profile-note">{t('profile.contactStaffRole')}</span>
          <div className="field">
            <label htmlFor="profile-bio">{t('profile.bio')}</label>
            <textarea
              id="profile-bio"
              className="profile-textarea"
              rows={4}
              placeholder={t('profile.bioPlaceholder')}
              value={bio}
              onChange={(e) => handleBioChange(e.target.value)}
              disabled={submitting}
            />
          </div>
        </>
      )}
      {staff && (
        <>
          <div className="profile-section">{t('profile.roleInfo')}</div>
          <ReadOnlyField label={t('profile.department')} value={staff.department} />
          <ReadOnlyField label={t('profile.position')} value={staff.position} />
          <span className="profile-note">{t('profile.contactStaffRole')}</span>
        </>
      )}

      {error && (
        <div className="profile-error" role="alert">
          {t(error)}
        </div>
      )}
      {saved && !changed && (
        <div className="profile-ok" role="status">
          {t('profile.saved')}
        </div>
      )}

      <div className="profile-actions">
        <button type="button" className="btn-secondary" onClick={handleCancel} disabled={!changed || submitting}>
          {t('profile.cancel')}
        </button>
        <button type="submit" className="btn-primary" disabled={!changed || submitting}>
          {submitting ? t('profile.saving') : t('profile.save')}
        </button>
      </div>
    </form>
  )
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="field-input">
        <span className="field-icon">
          <Icon name="lock" />
        </span>
        <input type="text" value={value} readOnly aria-label={label} />
      </div>
    </div>
  )
}
