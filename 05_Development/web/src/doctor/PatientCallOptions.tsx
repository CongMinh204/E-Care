import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { createPortal } from 'react-dom'
import type { StringeeCall, StringeeClient } from 'stringee'
import { ApiError } from '../api/client'
import { startPatientCall } from '../api/doctor/calls'
import { Icon } from '../components/Icon'
import { dialNumber } from './callPhone'
import '../css/patientCall.css'

interface CallDialogProps {
  patient: { patientId: number; fullName?: string | null; patientCode: string; phone?: string | null }
  close: () => void
  contacted?: boolean
  onResult: (contacted: boolean) => void
}

export function PatientCallDialog({ patient, close, contacted, onResult }: CallDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [method, setMethod] = useState<'choose' | 'sim' | 'voice' | 'result'>('choose')
  const [message, setMessage] = useState('')
  const number = dialNumber(patient.phone)
  const displayNumber = number?.replace(/^(0\d{3})(\d{3})(\d{3})$/, '$1 $2 $3')
  const name = patient.fullName?.trim() || 'Bệnh nhân'
  const parts = name.split(/\s+/)
  const initials = (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  const back = useCallback((result = '') => {
    setMessage(result)
    setMethod('choose')
  }, [])

  return createPortal(
    <dialog className="patient-call-dialog" ref={dialog} aria-labelledby="call-heading" aria-describedby="call-person"
      onCancel={event => {
        event.preventDefault()
        if (method === 'choose') close()
        else back()
      }}>
      <header>
        <h2 id="call-heading">Gọi điện</h2>
        <button aria-label="Đóng" onClick={close}><Icon name="x" size={19} /></button>
      </header>
      <div className="call-person" id="call-person">
        <span aria-hidden="true">{initials}</span>
        <div><strong>{name}</strong><small>{patient.patientCode} &nbsp;·&nbsp; {displayNumber || 'Chưa có số điện thoại'}</small></div>
      </div>
      {method === 'choose' && (
        <>
          <div className="call-choices">
            {message && <span role="status">{message}</span>}
            <button onClick={() => { setMessage(''); setMethod('voice') }}>
              <span className="call-icon"><Icon name="phoneCall" size={22} /></span>
              <span>Gọi qua E-Care<small>Gọi từ máy tính khi bệnh nhân mở ứng dụng</small></span>
              <Icon name="chevronRight" size={18} />
            </button>
            <button disabled={!number} onClick={() => { setMessage(''); setMethod('sim') }}>
              <span className="call-icon qr"><Icon name="qr" size={22} /></span>
              <span>Gọi qua SIM<small>{number ? 'Quét mã QR bằng điện thoại của bác sĩ' : 'Chưa có số điện thoại hợp lệ'}</small></span>
              <Icon name="chevronRight" size={18} />
            </button>
          </div>
          <footer className="call-result">
            <button onClick={() => setMethod('result')}><Icon name="clipboard" size={17} />Ghi kết quả</button>
          </footer>
        </>
      )}
      {method === 'result' && (
        <div className="call-panel">
          <strong>Kết quả liên hệ</strong>
          <button aria-pressed={contacted === true} onClick={() => onResult(true)}>Đã liên hệ</button>
          <button aria-pressed={contacted === false} onClick={() => onResult(false)}>Không nghe máy</button>
          <button onClick={() => back()}>Quay lại</button>
        </div>
      )}
      {method === 'sim' && number && (
        <div className="call-panel">
          <QRCodeSVG value={'tel:' + number} size={180} marginSize={4} level="M" title="Mã QR gọi qua SIM" />
          <strong>{number}</strong>
          {message && <span role="status">{message}</span>}
          <footer>
            <button onClick={() => back()}>Quay lại</button>
            <button className="copy" onClick={async () => {
              try {
                await navigator.clipboard.writeText(number)
                setMessage('Đã sao chép số điện thoại.')
              } catch {
                setMessage('Hãy chọn và sao chép số điện thoại phía trên.')
              }
            }}>Sao chép</button>
          </footer>
        </div>
      )}
      {method === 'voice' && (
        <VoiceCall patientId={patient.patientId} back={back} showResult={() => setMethod('result')} />
      )}
    </dialog>,
    document.body,
  )
}

function VoiceCall({ patientId, back, showResult }: {
  patientId: number
  back: (message: string) => void
  showResult: () => void
}) {
  const audio = useRef<HTMLAudioElement>(null)
  const activeCall = useRef<StringeeCall | null>(null)
  const [status, setStatus] = useState('Đang kết nối…')
  const [answered, setAnswered] = useState(false)
  const [micReady, setMicReady] = useState(false)
  const [muted, setMuted] = useState(false)
  const [needsPlay, setNeedsPlay] = useState(false)

  useEffect(() => {
    let closed = false
    let client: StringeeClient | undefined
    let local: MediaStream | undefined
    const player = audio.current!
    const timeout = window.setTimeout(() => finish('Chưa kết nối được. Bạn có thể gọi lại hoặc gọi qua SIM.'), 45000)

    function stop() {
      if (closed) return
      closed = true
      window.clearTimeout(timeout)
      const call = activeCall.current
      activeCall.current = null
      local?.getTracks().forEach(track => track.stop())
      player.srcObject = null
      if (!call || call.ended || !local) {
        if (call && !call.ended) call.hangup()
        call?.onRemove()
        client?.disconnect()
        return
      }
      // Keep the socket open for the SDK to acknowledge hang-up and release its peer.
      const fallback = window.setTimeout(() => {
        call.onRemove()
        client?.disconnect()
      }, 2000)
      call.hangup(() => {
        window.clearTimeout(fallback)
        call.onRemove()
        client?.disconnect()
      })
    }

    function finish(result: string) {
      if (closed) return
      stop()
      back(result)
    }

    async function connect() {
      if (!navigator.mediaDevices?.getUserMedia) {
        finish('Cần mở trang qua HTTPS hoặc localhost để dùng micrô.')
        return
      }
      const { StringeeClient, StringeeCall } = await import('stringee')
      if (closed) return
      // Confirm microphone access before sending an invitation to the patient.
      try {
        const microphone = await navigator.mediaDevices.getUserMedia({ audio: true })
        microphone.getTracks().forEach(track => track.stop())
      } catch {
        finish('Không mở được micrô. Hãy kiểm tra thiết bị và quyền truy cập.')
        return
      }
      if (closed) return
      const login = await startPatientCall(patientId)
      if (closed) return
      const connection = new StringeeClient(['wss://v1.stringee.com:6899/', 'wss://v2.stringee.com:6899/'])
      client = connection
      connection.on('disconnect', () => finish('Mất kết nối cuộc gọi.'))
      connection.on('requestnewtoken', () => finish('Phiên gọi đã hết hạn. Vui lòng gọi lại.'))
      connection.on('authen', result => {
        if (closed) {
          connection.disconnect()
          return
        }
        if (activeCall.current) return
        if (result.r !== 0 || result.userId !== login.userId) {
          finish('Không xác thực được cuộc gọi.')
          return
        }
        const call = new StringeeCall(connection, login.userId, login.to, false)
        activeCall.current = call
        call.on('addlocalstream', stream => {
          if (closed) stream.getTracks().forEach(track => track.stop())
          else {
            local = stream
            setMicReady(true)
          }
        })
        call.on('addremotestream', stream => {
          if (closed) return
          player.srcObject = stream
          player.play().catch(() => { if (!closed) setNeedsPlay(true) })
        })
        call.on('error', () => finish('Không gọi được. Hãy kiểm tra micrô và kết nối mạng.'))
        call.on('signalingstate', state => {
          if (closed) return
          // Stringee Web uses 2 for ringing, 3 for answered, 5 for busy and 6 for ended.
          if (state.code === 2) setStatus('Đang đổ chuông…')
          if (state.code === 3) {
            window.clearTimeout(timeout)
            setAnswered(true)
            setStatus('Đang trò chuyện')
          }
          if (state.code === 5) finish('Bệnh nhân đang bận hoặc đã từ chối.')
          if (state.code === 6) finish('Cuộc gọi đã kết thúc.')
          if (state.code < 0) finish('Không kết nối được. Hãy kiểm tra quyền micrô.')
        })
        setStatus('Đang gọi…')
        call.makeCall(response => {
          if (response.r !== 0) queueMicrotask(() => finish('Không gọi được. Hãy kiểm tra micrô và thử lại.'))
        })
      })
      connection.connect(login.token)
    }

    void connect().catch(error => {
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
        finish('Bạn không còn quyền gọi bệnh nhân này. Hãy tải lại danh sách.')
      } else {
        finish('Không thể gọi qua ứng dụng. Vui lòng thử lại sau.')
      }
    })
    return stop
  }, [patientId, back])

  return (
    <div className="call-panel">
      <span className="call-icon"><Icon name="phoneCall" size={24} /></span>
      <audio ref={audio} autoPlay />
      <strong role="status">{status}</strong>
      {needsPlay && <button onClick={() => audio.current?.play().then(() => setNeedsPlay(false)).catch(() => setNeedsPlay(true))}>Bật âm thanh</button>}
      <footer>
        {answered && micReady && <button aria-pressed={muted} onClick={() => {
          activeCall.current?.mute(!muted)
          setMuted(!muted)
        }}>{muted ? 'Bật mic' : 'Tắt mic'}</button>}
        <button className="end" onClick={() => answered ? showResult() : back('')}>
          {answered ? 'Kết thúc cuộc gọi' : 'Hủy cuộc gọi'}
        </button>
      </footer>
    </div>
  )
}
