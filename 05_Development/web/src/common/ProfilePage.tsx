import { ROLE_LABEL } from '../i18n/labels'
import { useEffect, useState, type FormEvent } from 'react'
import { fetchProfile } from '../api/common/auth'
import { ApiError } from '../api/client'
import { useAuth } from '../app/auth-context'
import { isWebRole } from '../app/menus'
import { Icon } from '../components/Icon'
import { errorKey } from '../i18n/errors'
import type { DoctorDetails, StaffDetails } from '../types/auth'
import '../css/ProfilePage.css'
import { initials } from './initials'

const MAX_NAME_LENGTH = 150
const MAX_BIO_LENGTH = 1000

/** UC-05 Update Personal Profile (screen User Profile): the full name can be changed, phone and email are read-only. */
export function ProfilePage() {
  const { user, updateProfile } = useAuth()
  // `name` is what is typed; the saved name is user.fullName.
  const [name, setName] = useState(user?.fullName ?? '')
  // Details of the role's own table, and the saved bio (a Doctor may change the bio).
  const [doctor, setDoctor] = useState<DoctorDetails | null>(null)
  const [staff, setStaff] = useState<StaffDetails | null>(null)
  const [bio, setBio] = useState('')
  const [error, setError] = useState<string | null>(null)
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
      setError('Vui lòng nhập họ và tên.')
      return
    }
    if (clean.length > MAX_NAME_LENGTH) {
      setError('Họ và tên tối đa 150 ký tự.')
      return
    }
    if (bio.length > MAX_BIO_LENGTH) {
      setError('Giới thiệu tối đa 1000 ký tự.')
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
      setError(e instanceof ApiError ? errorKey(e.code) : 'Đã có lỗi xảy ra. Vui lòng thử lại.')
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
          <div className="profile-role">{ROLE_LABEL[user.role]}</div>
        </div>
      </div>

      <div className="field">
        <label htmlFor="profile-name">Họ và tên</label>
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
        <label htmlFor="profile-phone">Số điện thoại</label>
        <div className="field-input">
          <span className="field-icon">
            <Icon name="lock" />
          </span>
          <input id="profile-phone" type="text" value={user.phone} readOnly />
        </div>
        <span className="profile-note">Liên hệ Staff để đổi</span>
      </div>

      <div className="field">
        <label htmlFor="profile-email">Email</label>
        <div className="field-input">
          <span className="field-icon">
            <Icon name="lock" />
          </span>
          <input id="profile-email" type="text" value={user.email || 'Chưa có'} readOnly />
        </div>
        <span className="profile-note">Liên hệ Staff để đổi</span>
      </div>

      <div className="field">
        <label htmlFor="profile-cccd">CCCD</label>
        <div className="field-input">
          <span className="field-icon">
            <Icon name="lock" />
          </span>
          <input id="profile-cccd" type="text" value={user.cccd} readOnly disabled />
        </div>
        <span className="profile-note">Liên hệ Staff để đổi</span>
      </div>

      {doctor && (
        <>
          <div className="profile-section">Thông tin chuyên môn</div>
          <ReadOnlyField label="Chuyên khoa" value={doctor.specialty} />
          <ReadOnlyField label="Số giấy phép hành nghề" value={doctor.licenseNumber} />
          <ReadOnlyField label="Bằng cấp" value={doctor.qualification} />
          <ReadOnlyField label="Số năm kinh nghiệm" value={String(doctor.yearsOfExperience)} />
          <ReadOnlyField label="Phòng khám" value={doctor.room} />
          <span className="profile-note">Thông tin chuyên môn do Staff cập nhật.</span>
          <div className="field">
            <label htmlFor="profile-bio">Giới thiệu</label>
            <textarea
              id="profile-bio"
              className="profile-textarea"
              rows={4}
              placeholder="Giới thiệu ngắn về bạn"
              value={bio}
              onChange={(e) => handleBioChange(e.target.value)}
              disabled={submitting}
            />
          </div>
        </>
      )}
      {staff && (
        <>
          <div className="profile-section">Thông tin chuyên môn</div>
          <ReadOnlyField label="Phòng ban" value={staff.department} />
          <ReadOnlyField label="Chức vụ" value={staff.position} />
          <span className="profile-note">Thông tin chuyên môn do Staff cập nhật.</span>
        </>
      )}

      {error && (
        <div className="profile-error" role="alert">
          {error}
        </div>
      )}
      {saved && !changed && (
        <div className="profile-ok" role="status">
          Đã lưu hồ sơ
        </div>
      )}

      <div className="profile-actions">
        <button type="button" className="btn-secondary" onClick={handleCancel} disabled={!changed || submitting}>
          Hủy
        </button>
        <button type="submit" className="btn-primary" disabled={!changed || submitting}>
          {submitting ? 'Đang lưu…' : 'Lưu'}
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
