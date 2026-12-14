import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { sendAppointmentReminder } from '../api/doctor/patients'
import { errorMessage, useI18n } from '../i18n/context'
import type { DoctorPatientSummary } from '../api/doctor/patients'
import { Icon } from '../components/Icon'
import { formatClinicDate } from './patientList'

const titles = { pin: 'Ghim rà soát hôm nay', remind: 'Nhắc tái khám' }
export type AgendaAction = keyof typeof titles

interface Props {
  action: AgendaAction
  patient: DoctorPatientSummary
  now: string
  saving: boolean
  error: string
  onSave: (patient: DoctorPatientSummary, note: string) => void
  close: () => void
}

export function AgendaDialog({ action, patient, now, saving, error, onSave, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const today = now.slice(0, 10)
  // Keep the original version while polling so a stale draft cannot overwrite a newer edit.
  const [original] = useState(patient)
  const pin = original.review
  const [note, setNote] = useState(pin?.note ?? '')
  const [sending, setSending] = useState(false)
  const busy = saving || sending
  const firstVisit = action === 'remind' && !original.lastCompletedAt
  const title = action === 'pin' && pin ? 'Sửa ghim rà soát' : firstVisit ? 'Nhắc lịch khám' : titles[action]

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  return (
    <dialog ref={dialog} className="ag-dialog" aria-labelledby="ag-title" onCancel={event => busy ? event.preventDefault() : close()}>
      <div className="ag-flex">
        <h2 id="ag-title">{title} — {patient.fullName} ({patient.patientCode})</h2>
        <button type="button" aria-label="Đóng" disabled={busy} onClick={close}><Icon name="x" size={18} /></button>
      </div>
      {action === 'remind' ? (
        <ReminderForm patient={original} today={today} sending={sending} setSending={setSending} close={close} />
      ) : (
        <form onSubmit={event => {
          event.preventDefault()
          onSave(original, note.trim())
        }}>
          <label>Ghi chú (không bắt buộc)
            <textarea disabled={saving} rows={3} maxLength={350} value={note}
              placeholder="Ghi nội dung cần rà soát…" onChange={e => setNote(e.target.value)} />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="ag-actions">
            <button type="button" disabled={saving} onClick={close}>Hủy</button>
            <button className="primary" disabled={saving}>{pin ? 'Lưu thay đổi' : 'Ghim rà soát'}</button>
          </div>
        </form>
      )}
    </dialog>
  )
}

interface ReminderProps {
  patient: DoctorPatientSummary
  today: string
  sending: boolean
  setSending: (sending: boolean) => void
  close: () => void
}

function ReminderForm({ patient, today, sending, setSending, close }: ReminderProps) {
  const { t } = useI18n()
  const bookedAt = patient.nextBookedAt ?? null
  const [date, setDate] = useState(bookedAt?.slice(0, 10) ?? today)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [sentContent, setSentContent] = useState('')

  async function send() {
    if (sending) return
    setSending(true)
    setError('')
    try {
      const notification = await sendAppointmentReminder(patient.patientId, date, bookedAt, note)
      setSentContent(notification.content)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'REMINDER_BOOKING_CHANGED') {
        setError('Lịch khám đã thay đổi. Vui lòng đóng cửa sổ và kiểm tra lại lịch trước khi gửi.')
      } else if (err instanceof ApiError && err.code === 'REMINDER_DATE_PAST') {
        setError('Ngày đã chọn đã qua. Vui lòng kiểm tra lại ngày khám.')
      } else {
        setError(errorMessage(t, err))
      }
    } finally {
      setSending(false)
    }
  }

  if (sentContent) {
    return (
      <>
        <p role="status">Đã gửi lời nhắc qua E-Care.</p>
        <p>{sentContent}</p>
        <div className="ag-actions"><button className="primary" onClick={close}>Đóng</button></div>
      </>
    )
  }

  return (
    <form onSubmit={event => { event.preventDefault(); void send() }}>
      {bookedAt ? (
        <p>Lịch đã đặt · {formatClinicDate(bookedAt, true)}</p>
      ) : (
        <label>Ngày tái khám dự kiến
          <input required type="date" disabled={sending} min={today} value={date} onChange={e => setDate(e.target.value)} />
        </label>
      )}
      <label>Nội dung nhắc
        <textarea disabled={sending} rows={3} maxLength={160} value={note}
          placeholder="Lời nhắn thêm cho bệnh nhân…" onChange={e => setNote(e.target.value)} />
      </label>
      <small>Gửi thông báo ngay qua E-Care. {bookedAt ? 'Lịch đã đặt được giữ nguyên.' : 'Bệnh nhân vẫn cần đặt lịch khám.'}</small>
      {error && <p role="alert">{error}</p>}
      <div className="ag-actions">
        <button type="button" disabled={sending} onClick={close}>Hủy</button>
        <button className="primary" disabled={sending}>{sending ? 'Đang gửi…' : 'Gửi lời nhắc'}</button>
      </div>
    </form>
  )
}
