import { createElement, useState } from 'react'
import { ApiError } from '../api/client'
import { Icon } from '../components/Icon'
import { assignDoctor, type AssignableDoctor } from '../api/staff/doctorReports'
import { errorKey, useI18n } from '../i18n/context'
import type { AppointmentRow } from '../types/appointment'

interface Props {
  row: AppointmentRow
  /** Active doctors to choose from. */
  doctors: AssignableDoctor[]
  /** Called after the responsible doctor was saved, so the list reloads. */
  onAssigned: () => void
}

/**
 * "Bác sĩ phụ trách" cell of the check-in list (ST_CheckIn, BR-01):
 * - has a responsible doctor: the name and a link to change it right here;
 * - none and checked in: a doctor list (the examining doctor is suggested) and "Assign";
 * - none and not checked in yet: "none", assign after check-in.
 */
export function ResponsibleDoctorCell({ row, doctors, onAssigned }: Props) {
  const { t } = useI18n()
  const [editing, setEditing] = useState(false)
  const [choice, setChoice] = useState<number>(row.doctorId)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // "!= null" also covers a missing field (an older back end that does not send it).
  const hasDoctor = row.responsibleDoctorId != null
  const checkedIn = row.checkInTime != null

  if (!hasDoctor && !checkedIn) {
    return (
      <div>
        <span className="appt-resp-none">{t('checkIn.noResponsible')}</span>
        <div className="appt-hint">{t('checkIn.assignAfterCheckIn')}</div>
      </div>
    )
  }

  if (hasDoctor && !editing) {
    return (
      <div className="appt-responsible">
        <span className="appt-resp-name">
          {t('role.doctorPrefix')} {row.responsibleDoctorName}
        </span>
        <button
          type="button"
          className="appt-resp-change"
          onClick={() => {
            setChoice(row.responsibleDoctorId ?? row.doctorId)
            setError(null)
            setEditing(true)
          }}
        >
          {t('checkIn.change')}
        </button>
      </div>
    )
  }

  const unchanged = hasDoctor && choice === row.responsibleDoctorId

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await assignDoctor([row.patientId], choice)
      setEditing(false)
      onAssigned()
    } catch (err) {
      setError(err instanceof ApiError ? err.code : 'UNKNOWN')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="appt-resp-edit">
      {!hasDoctor && (
        <span className="appt-resp-pill">
          <i />
          {t('checkIn.noResponsibleDoctor')}
        </span>
      )}
      <div className="appt-resp-controls">
        <div className="appt-resp-select">
          <select
            value={choice}
            disabled={saving}
            aria-label={t('checkIn.col.responsible')}
            onChange={(e) => setChoice(Number(e.target.value))}
          >
            {/* Customizable select: the closed box shows a copy of the chosen option (name only, CSS hides the number). */}
            <button type="button">{createElement('selectedcontent')}</button>
            {/* The name stays on the left, the number of Active patients on the right (shown in the open list only). */}
            <optgroup label={t('checkIn.doctorLoad')}>
              {doctors.map((d) => (
                <option key={d.doctorId} value={d.doctorId}>
                  <span className="appt-doc-name">
                    {t('role.doctorPrefix')} {d.doctorName}
                  </span>
                  <span className="appt-doc-count">
                    <span className="appt-doc-sep"> · </span>
                    {t('checkIn.patientCount').replace('{n}', String(d.managedPatients))}
                  </span>
                </option>
              ))}
            </optgroup>
          </select>
          <Icon name="chevron" size={16} />
        </div>
        <button type="button" className="appt-resp-save" disabled={saving || unchanged} onClick={save}>
          <Icon name="tick" size={16} />
          {hasDoctor ? t('checkIn.save') : t('checkIn.assign')}
        </button>
        {hasDoctor && (
          <button type="button" className="appt-resp-cancel" disabled={saving} onClick={() => setEditing(false)}>
            {t('checkIn.cancel')}
          </button>
        )}
      </div>
      {!hasDoctor && <div className="appt-hint">{t('checkIn.suggestHint')}</div>}
      {error && <div className="appt-error">{t(errorKey(error))}</div>}
    </div>
  )
}
