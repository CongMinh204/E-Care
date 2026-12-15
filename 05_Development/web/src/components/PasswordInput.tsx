import { useState, type InputHTMLAttributes } from 'react'
import { Icon } from './Icon'

/** Password box with a lock icon on the left and an eye button on the right to show or hide the text. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="field-input">
      <span className="field-icon">
        <Icon name="lock" />
      </span>
      <input {...props} type={visible ? 'text' : 'password'} className="field-input-password" />
      <button
        type="button"
        className="field-eye"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        title={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        disabled={props.disabled}
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} />
      </button>
    </div>
  )
}
