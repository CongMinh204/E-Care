import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { createPortal } from 'react-dom'
import { Icon } from '../components/Icon'
import { dialNumber } from './callPhone'
import '../css/patientCall.css'

interface CallDialogProps {
  patient: { patientId: number; fullName?: string | null; patientCode: string; phone?: string | null }
  close: () => void
}

export function PatientCallDialog({ patient, close }: CallDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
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

  async function copyNumber(phone: string) {
    try {
      await navigator.clipboard.writeText(phone)
      setMessage('Đã sao chép số điện thoại.')
    } catch {
      setMessage('Hãy chọn và sao chép số điện thoại phía trên.')
    }
  }

  return createPortal(
    <dialog className="patient-call-dialog" ref={dialog} aria-labelledby="call-heading" aria-describedby="call-person"
      onCancel={close}>
      <header>
        <h2 id="call-heading">Gọi qua SIM</h2>
        <button aria-label="Đóng" onClick={close}><Icon name="x" size={19} /></button>
      </header>
      <div className="call-person" id="call-person">
        <span aria-hidden="true">{initials}</span>
        <div><strong>{name}</strong><small>{patient.patientCode} &nbsp;·&nbsp; {displayNumber || 'Chưa có số điện thoại'}</small></div>
      </div>
      {number ? (
        <div className="call-panel">
          <small>Quét mã QR bằng điện thoại của bác sĩ để mở trình quay số.</small>
          <QRCodeSVG value={'tel:' + number} size={180} marginSize={4} level="M" title="Mã QR gọi qua SIM" />
          <strong>{number}</strong>
          {message && <span role="status">{message}</span>}
          <button className="copy" onClick={() => copyNumber(number)}>Sao chép</button>
        </div>
      ) : (
        <div className="call-panel">Chưa có số điện thoại hợp lệ để tạo mã QR.</div>
      )}
    </dialog>,
    document.body,
  )
}
