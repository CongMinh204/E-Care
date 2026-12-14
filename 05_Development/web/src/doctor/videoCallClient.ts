import { ApiError } from '../api/client'
import { cancelVideoInvitation, getVideoCall, startVideoCall, type VideoInvitation } from '../api/doctor/videoCalls'

export interface VideoInvitationState { invitation: VideoInvitation | null; loading: boolean; error: string }

export function videoError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'VIDEO_CALL_BUSY') return 'Bác sĩ hoặc bệnh nhân đang có lời mời khác chưa trả lời.'
    if (error.code === 'VIDEO_CALL_EXPIRED') return 'Lời mời đã hết hạn hoặc đã được xử lý. Hãy tải lại trạng thái.'
    if (error.status === 403) return 'Không còn quyền mời bệnh nhân này gọi video.'
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    if (error.status === 404) return 'Không tìm thấy lời mời hoặc bệnh nhân. Vui lòng tải lại trang.'
  }
  return 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.'
}

/** Tracks an invitation, never media or the lifetime of the external Jitsi room. */
export function createVideoInvitation(patientId: number, onState: (state: VideoInvitationState) => void) {
  let disposed = false, started = false, visible = true, polling = false, cancelling = false, revision = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let state: VideoInvitationState = { invitation: null, loading: true, error: '' }
  function publish(next: VideoInvitationState) { state = next; if (!disposed && visible) onState(next) }
  function schedule() {
    clearTimeout(timer)
    if (!disposed && visible && !state.error && state.invitation
        && ['PENDING', 'ACCEPTED'].includes(state.invitation.status)) timer = setTimeout(() => { void refresh() }, 2000)
  }
  async function start() {
    if (started || disposed) return
    started = true
    publish({ ...state, loading: true, error: '' })
    // StrictMode's discarded effect must not create a competing server invitation.
    await Promise.resolve()
    if (disposed) return
    try {
      const invitation = await startVideoCall(patientId)
      if (disposed) {
        if (invitation.status === 'PENDING') void cancelVideoInvitation(invitation.invitationId).catch(() => {})
        return
      }
      publish({ invitation, loading: false, error: '' })
      schedule()
    } catch (error) { started = false; if (!disposed) publish({ invitation: null, loading: false, error: videoError(error) }) }
  }
  async function refresh() {
    if (disposed || !visible || polling || cancelling || !state.invitation) return
    clearTimeout(timer); polling = true
    const version = revision, id = state.invitation.invitationId
    publish({ ...state, loading: true, error: '' })
    try {
      const invitation = await getVideoCall(id)
      if (!disposed && visible && version === revision) publish({ invitation, loading: false, error: '' })
    } catch (error) {
      if (!disposed && visible && version === revision) publish({ ...state, loading: false, error: videoError(error) })
    } finally { polling = false; schedule() }
  }
  async function cancel() {
    if (disposed || cancelling || state.invitation?.status !== 'PENDING') return
    clearTimeout(timer); cancelling = true; revision++
    publish({ ...state, loading: true, error: '' })
    try {
      const invitation = await cancelVideoInvitation(state.invitation.invitationId)
      if (!disposed) publish({ invitation, loading: false, error: '' })
    } catch (error) { if (!disposed) publish({ ...state, loading: false, error: videoError(error) }) }
    finally { cancelling = false; schedule() }
  }
  function setVisible(value: boolean) {
    if (disposed || value === visible) return
    visible = value; revision++; clearTimeout(timer)
    if (visible) { publish({ ...state, loading: true }); void refresh() }
  }
  function dispose() {
    if (disposed) return
    disposed = true; revision++; clearTimeout(timer)
    if (state.invitation?.status === 'PENDING' && !cancelling) void cancelVideoInvitation(state.invitation.invitationId).catch(() => {})
  }
  return { start, refresh, cancel, setVisible, dispose }
}
