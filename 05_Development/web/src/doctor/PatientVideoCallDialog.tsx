import { useEffect, useRef, useState } from 'react'
import { createVideoInvitation, type VideoInvitationState } from './videoCallClient'
import '../css/patientVideoCall.css'

interface Props { patientId: number; name: string; close: () => void }
const labels = {
  PENDING: 'Đã gửi lời mời. Đang chờ bệnh nhân trả lời.',
  ACCEPTED: 'Bệnh nhân đã bấm tham gia.',
  DECLINED: 'Bệnh nhân đã từ chối lời mời.',
  CANCELLED: 'Đã hủy lời mời.',
  EXPIRED: 'Lời mời đã hết thời gian chờ.',
}

export function PatientVideoCallDialog({ patientId, name, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const session = useRef<ReturnType<typeof createVideoInvitation> | null>(null)
  const [state, setState] = useState<VideoInvitationState>({ invitation: null, loading: true, error: '' })
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    const invitation = createVideoInvitation(patientId, setState)
    session.current = invitation
    invitation.setVisible(!document.hidden)
    void invitation.start()
    const visibility = () => invitation.setVisible(!document.hidden)
    const leave = () => invitation.dispose()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', leave)
    return () => {
      invitation.dispose(); session.current = null
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      element.close()
    }
  }, [patientId])
  const invitation = state.invitation
  const roomUrl = invitation?.roomUrl
  const validRoom = roomUrl && (() => {
    try { const url = new URL(roomUrl); return url.protocol === 'https:' && !url.username && !url.password }
    catch { return false }
  })()
  return <dialog ref={dialog} className="ag-dialog patient-video" aria-labelledby="video-title" onCancel={close}>
    <div className="ag-flex"><h2 id="video-title">Gọi video — {name}</h2>
      <button aria-label="Đóng" onClick={close}>×</button></div>
    <div className="patient-video-invitation">
      <p role="status">{invitation ? labels[invitation.status] : state.loading ? 'Đang gửi lời mời…' : 'Chưa gửi được lời mời.'}</p>
      <p>Mở phòng Jitsi trên trình duyệt trước để bệnh nhân tham gia. Khi tạo phòng, Jitsi có thể yêu cầu bác sĩ đăng nhập.</p>
      {state.error && <p role="alert">{state.error}</p>}
    </div>
    <div className="ag-actions">
      {validRoom && !state.error && !state.loading && <a className="video-room-link" href={roomUrl} target="_blank" rel="noopener noreferrer"
        referrerPolicy="no-referrer">{invitation?.status === 'ACCEPTED' ? 'Mở lại phòng Jitsi' : 'Mở phòng Jitsi'}</a>}
      {state.error && <button onClick={() => { if (invitation) void session.current?.refresh(); else void session.current?.start() }}>Thử lại</button>}
      {invitation?.status === 'PENDING' && <button disabled={state.loading} onClick={() => { void session.current?.cancel() }}>Hủy lời mời</button>}
      <button onClick={close}>Đóng</button>
    </div>
  </dialog>
}
