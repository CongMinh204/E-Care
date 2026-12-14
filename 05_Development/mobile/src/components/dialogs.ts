import { Alert, Platform } from 'react-native'

export type DialogTone = 'info' | 'success' | 'warning' | 'danger'

export type DialogPayload =
  | {
      kind: 'notice'
      title: string
      message: string
      okLabel: string
      tone: DialogTone
      onOk?: () => void
    }
  | {
      kind: 'confirm'
      title: string
      message: string
      confirmLabel: string
      cancelLabel: string
      tone: DialogTone
      onConfirm: () => void
    }

type DialogListener = (payload: DialogPayload) => void

let listener: DialogListener | null = null

export function registerDialogListener(fn: DialogListener): () => void {
  listener = fn
  return () => {
    if (listener === fn) listener = null
  }
}

function inferTone(title: string, confirmLabel?: string): DialogTone {
  const text = `${title} ${confirmLabel ?? ''}`.toLowerCase()
  if (
    text.includes('thành công') ||
    text.includes('đã gửi') ||
    text.includes('đã xác nhận') ||
    text.includes('hoàn thành công việc')
  ) {
    return 'success'
  }
  if (
    text.includes('lỗi') ||
    text.includes('không thể') ||
    text.includes('chưa gửi') ||
    text.includes('chưa xác nhận') ||
    text.includes('hủy') ||
    text.includes('xóa') ||
    text.includes('từ chối')
  ) {
    return 'danger'
  }
  if (text.includes('thiếu') || text.includes('cảnh báo') || text.includes('lưu ý')) {
    return 'warning'
  }
  return 'info'
}

/**
 * Cross-platform styled confirmation popup (centered E-Care modal on Web, iOS, Android).
 * Falls back to native Alert / window.confirm only if DialogHost is not mounted.
 */
export function confirmAction(
  title: string,
  message: string,
  onConfirm: () => void,
  confirmLabel = 'Xác nhận',
  options?: { cancelLabel?: string; tone?: DialogTone },
): void {
  const tone = options?.tone ?? inferTone(title, confirmLabel)
  if (listener) {
    listener({
      kind: 'confirm',
      title,
      message,
      confirmLabel,
      cancelLabel: options?.cancelLabel ?? 'Hủy',
      tone,
      onConfirm,
    })
    return
  }
  if (Platform.OS === 'web') {
    const ok = globalThis.confirm ? globalThis.confirm(`${title}\n\n${message}`) : true
    if (ok) onConfirm()
    return
  }
  Alert.alert(title, message, [
    { text: options?.cancelLabel ?? 'Đóng', style: 'cancel' },
    { text: confirmLabel, style: tone === 'danger' ? 'destructive' : 'default', onPress: onConfirm },
  ])
}

/**
 * Cross-platform styled notice popup (centered E-Care modal on Web, iOS, Android).
 */
export function showNotice(
  title: string,
  message: string,
  onOk?: () => void,
  okLabel = 'Đã hiểu',
  tone?: DialogTone,
): void {
  const resolvedTone = tone ?? inferTone(title)
  if (listener) {
    listener({
      kind: 'notice',
      title,
      message,
      okLabel,
      tone: resolvedTone,
      onOk,
    })
    return
  }
  if (Platform.OS === 'web') {
    if (globalThis.alert) globalThis.alert(`${title}\n\n${message}`)
    onOk?.()
    return
  }
  Alert.alert(title, message, [{ text: okLabel, onPress: onOk }])
}
