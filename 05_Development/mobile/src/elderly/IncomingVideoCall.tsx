import { useEffect, useRef, useState } from 'react'
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '../auth/auth-context'
import { colors } from '../components/theme'
import { createVideoReceiver, type ReceiverState } from './videoCallClient'

export function IncomingVideoCall() {
  const { user } = useAuth()
  return user?.role === 'ELDERLY' ? <VideoInvitations key={user.userId} /> : null
}

function VideoInvitations() {
  const [state, setState] = useState<ReceiverState>({ invitation: null, accepted: null, busy: false, error: '' })
  const receiver = useRef<ReturnType<typeof createVideoReceiver> | null>(null)
  const insets = useSafeAreaInsets()
  useEffect(() => {
    const current = createVideoReceiver(setState)
    receiver.current = current
    current.setActive(AppState.currentState === 'active')
    const subscription = AppState.addEventListener('change', value => current.setActive(value === 'active'))
    return () => { current.dispose(); subscription.remove(); receiver.current = null }
  }, [])
  const actions = receiver.current
  return <>
    <Modal visible={Boolean(state.invitation)} transparent animationType="fade" onRequestClose={() => { void actions?.decline() }}>
      <View style={styles.overlay}>
        <View style={styles.panel} accessibilityViewIsModal>
          <Text style={styles.title}>Lời mời gọi video</Text>
          <Text style={styles.text}>Bác sĩ {state.invitation?.doctorName} mời bác tham gia gọi video.</Text>
          {state.error ? <Text accessibilityRole="alert" style={styles.error}>{state.error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={state.busy} style={[styles.join, state.busy && styles.disabled]}
            onPress={() => { void actions?.accept() }}><Text style={styles.joinText}>{state.busy ? 'Đang xử lý…' : 'Tham gia'}</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={state.busy} style={styles.secondary}
            onPress={() => { void actions?.decline() }}><Text style={styles.text}>Từ chối</Text></Pressable>
          {state.error && <Pressable accessibilityRole="button" disabled={state.busy} style={styles.secondary}
            onPress={() => actions?.dismiss()}><Text style={styles.text}>Đóng</Text></Pressable>}
        </View>
      </View>
    </Modal>
    {!state.invitation && (state.accepted || state.error) ? <View style={[styles.card, { bottom: insets.bottom + 64 }]}>
      <Text style={styles.title}>{state.accepted ? 'Phòng gọi với bác sĩ' : 'Lời mời gọi video'}</Text>
      {state.error ? <Text accessibilityRole="alert" style={styles.error}>{state.error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={state.busy} style={styles.join}
        onPress={() => { if (state.accepted) void actions?.reopen(); else void actions?.refresh() }}>
        <Text style={styles.joinText}>{state.busy ? 'Đang mở…' : state.accepted ? 'Mở lại phòng Jitsi' : 'Thử lại'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={state.busy} style={styles.secondary} onPress={() => actions?.dismiss()}><Text style={styles.text}>Đóng</Text></Pressable>
    </View> : null}
  </>
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.5)' },
  panel: { backgroundColor: colors.card, borderRadius: 18, padding: 24, gap: 16 },
  card: { position: 'absolute', left: 12, right: 12, zIndex: 20, elevation: 8, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 18, gap: 10 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  text: { color: colors.text, fontSize: 20, lineHeight: 28, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 18, lineHeight: 26 },
  join: { backgroundColor: colors.primary, minHeight: 56, justifyContent: 'center', alignItems: 'center', borderRadius: 12, padding: 12 },
  joinText: { color: colors.textOnPrimary, fontSize: 21, fontWeight: '700' },
  secondary: { minHeight: 52, alignItems: 'center', justifyContent: 'center', padding: 10 },
  disabled: { opacity: 0.6 },
})
