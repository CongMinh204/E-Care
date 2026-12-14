import * as WebBrowser from 'expo-web-browser'
import { ApiError } from '../api/client'
import { acceptVideoInvitation, declineVideoInvitation, fetchIncomingVideoInvitation, getVideoInvitation,
  type VideoInvitation } from '../api/elderly/videoCalls'

export interface ReceiverState {
  invitation: VideoInvitation | null
  accepted: VideoInvitation | null
  busy: boolean
  error: string
}

export async function openVideoRoom(roomUrl: string): Promise<void> {
  const url = new URL(roomUrl)
  const trusted = new URL(process.env.EXPO_PUBLIC_JITSI_BASE_URL ?? 'https://meet.jit.si')
  if (url.protocol !== 'https:' || url.origin !== trusted.origin || url.username || url.password) throw new Error('Invalid room URL')
  const result = await WebBrowser.openBrowserAsync(url.toString(), { showTitle: true })
  if (result.type === 'locked') throw new Error('Browser unavailable')
}

function invitationError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Bác hãy đăng nhập lại.'
    if (error.status === 403) return 'Bác không còn quyền tham gia phòng gọi này.'
    if (error.status === 404 || error.status === 409) return 'Lời mời không còn hiệu lực. Bác hãy chờ lời mời mới.'
  }
  return 'Không kết nối được máy chủ. Bác hãy kiểm tra Wi-Fi và thử lại.'
}

/** Foreground invitation polling; the external browser owns the actual meeting. */
export function createVideoReceiver(onState: (state: ReceiverState) => void) {
  let disposed = false, active = false, polling = false, revision = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let state: ReceiverState = { invitation: null, accepted: null, busy: false, error: '' }
  function publish(next: ReceiverState) { state = next; if (!disposed && active) onState(next) }
  function schedule() {
    clearTimeout(timer)
    if (!disposed && active && !state.error && !state.busy) timer = setTimeout(() => { void refresh() }, 2000)
  }
  async function refresh() {
    if (disposed || !active || polling || state.busy) return
    clearTimeout(timer); polling = true
    const version = revision
    try {
      const invitation = await fetchIncomingVideoInvitation()
      if (!disposed && active && revision === version) {
        const accepted = state.accepted && Date.now() < Date.parse(state.accepted.roomExpiresAt) ? state.accepted : null
        publish({ ...state, invitation: invitation ?? null, accepted, error: '' })
      }
    } catch (error) {
      if (!disposed && active && revision === version) publish({ ...state, error: invitationError(error) })
    } finally { polling = false; schedule() }
  }
  function setActive(value: boolean) {
    if (disposed || active === value) return
    active = value; revision++; clearTimeout(timer)
    if (active) { publish(state); void refresh() }
  }
  async function launch(invitation: VideoInvitation) {
    if (disposed || !active) return
    try {
      if (!invitation.roomUrl) throw new Error('Missing room URL')
      await openVideoRoom(invitation.roomUrl)
    } catch {
      if (!disposed) publish({ ...state, error: 'Không mở được phòng gọi. Bác hãy thử lại.' })
    }
  }
  async function accept() {
    const invitation = state.invitation
    if (disposed || !active || state.busy || !invitation) return
    if (Date.now() >= Date.parse(invitation.invitationExpiresAt)) {
      publish({ ...state, invitation: null, error: 'Lời mời đã hết thời gian chờ. Bác hãy chờ lời mời mới.' }); return
    }
    revision++; clearTimeout(timer); publish({ ...state, busy: true, error: '' })
    const version = revision
    try {
      const accepted = await acceptVideoInvitation(invitation.invitationId)
      if (disposed) return
      publish({ ...state, invitation: null, accepted })
      if (version === revision) await launch(accepted)
    } catch (error) {
      if (!disposed) publish({ ...state, invitation: error instanceof ApiError && [403, 404, 409].includes(error.status) ? null : state.invitation,
        error: invitationError(error) })
    } finally { if (!disposed) publish({ ...state, busy: false }); schedule() }
  }
  async function decline() {
    const invitation = state.invitation
    if (disposed || !active || state.busy || !invitation) return
    revision++; clearTimeout(timer); publish({ ...state, busy: true, error: '' })
    try {
      await declineVideoInvitation(invitation.invitationId)
      if (!disposed) publish({ ...state, invitation: null })
    } catch (error) {
      if (!disposed) publish({ ...state, invitation: error instanceof ApiError && [403, 404, 409].includes(error.status) ? null : state.invitation,
        error: invitationError(error) })
    }
    finally { if (!disposed) publish({ ...state, busy: false }); schedule() }
  }
  async function reopen() {
    const accepted = state.accepted
    if (disposed || !active || state.busy || !accepted) return
    if (Date.now() >= Date.parse(accepted.roomExpiresAt)) { publish({ ...state, accepted: null }); return }
    revision++; clearTimeout(timer); publish({ ...state, busy: true, error: '' })
    const version = revision
    try {
      const current = await getVideoInvitation(accepted.invitationId)
      if (disposed) return
      if (current.status !== 'ACCEPTED') throw new ApiError(409, 'VIDEO_CALL_EXPIRED')
      publish({ ...state, accepted: current })
      if (version === revision) await launch(current)
    } catch (error) {
      if (!disposed) publish({ ...state, accepted: error instanceof ApiError && [403, 404, 409].includes(error.status) ? null : state.accepted,
        error: invitationError(error) })
    } finally { if (!disposed) publish({ ...state, busy: false }); schedule() }
  }
  function dispose() { disposed = true; revision++; clearTimeout(timer) }
  function dismiss() {
    if (state.busy) return
    if (state.invitation) { publish({ ...state, invitation: null }); return }
    publish({ ...state, accepted: null, error: '' }); schedule()
  }
  return { setActive, refresh, accept, decline, reopen, dispose, dismiss }
}
