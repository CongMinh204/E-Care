import { Alert, Platform } from 'react-native'

/**
 * Cross-platform confirmation dialog: uses window.confirm on web (where Alert.alert
 * with buttons is a no-op in react-native-web) and native Alert.alert on iOS/Android.
 */
export function confirmAction(
  title: string,
  message: string,
  onConfirm: () => void,
  confirmLabel = 'Xác nhận',
): void {
  if (Platform.OS === 'web') {
    const ok = globalThis.confirm ? globalThis.confirm(`${title}\n\n${message}`) : true
    if (ok) onConfirm()
    return
  }
  Alert.alert(title, message, [
    { text: 'Đóng', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ])
}

/** Cross-platform notice dialog with optional callback after user acknowledges. */
export function showNotice(title: string, message: string, onOk?: () => void, okLabel = 'OK'): void {
  if (Platform.OS === 'web') {
    if (globalThis.alert) globalThis.alert(`${title}\n\n${message}`)
    onOk?.()
    return
  }
  Alert.alert(title, message, [{ text: okLabel, onPress: onOk }])
}
