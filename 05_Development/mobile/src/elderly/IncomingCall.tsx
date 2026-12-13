import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert, AppState, Modal, NativeModules, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, Vibration, View,
} from 'react-native'
import type { StringeeCall } from 'stringee-react-native-v2'
import { requestCallToken, verifyIncomingCall } from '../api/elderly/calls'

export function IncomingCall() {
  const current = useRef<StringeeCall | null>(null)
  const ringing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const answering = useRef(false)
  const [doctor, setDoctor] = useState('')
  const [status, setStatus] = useState<'ringing' | 'connecting' | 'talking'>('ringing')

  const clearCall = useCallback((call: StringeeCall) => {
    if (current.current !== call) return
    current.current = null
    answering.current = false
    if (ringing.current) clearTimeout(ringing.current)
    Vibration.cancel()
    call.unregisterEvents()
    setDoctor('')
    setStatus('ringing')
  }, [])

  const endCall = useCallback(() => {
    const call = current.current
    if (!call) return
    const done = answering.current ? call.hangup() : call.reject()
    clearCall(call)
    void done.catch(() => {}).finally(() => call.clean())
  }, [clearCall])

  useEffect(() => {
    // Expo Go and mobile web can still use the rest of E-Care.
    if (Platform.OS === 'web' || !NativeModules.RNStringeeClient) return
    const { StringeeClient, StringeeClientListener, StringeeCallListener } =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- Only load the SDK in native builds.
      require('stringee-react-native-v2') as typeof import('stringee-react-native-v2')
    const client = new StringeeClient()
    const listener = new StringeeClientListener()
    let disposed = false
    let loading = false
    let retry: ReturnType<typeof setTimeout> | undefined

    async function connect() {
      if (disposed || loading || AppState.currentState !== 'active') return
      loading = true
      clearTimeout(retry)
      try {
        const login = await requestCallToken()
        if (!disposed) client.connect(login.token)
      } catch {
        if (!disposed) retry = setTimeout(connect, 30000)
      } finally {
        loading = false
      }
    }

    listener.onConnect = () => clearTimeout(retry)
    listener.onRequestAccessToken = connect
    listener.onFailWithError = () => {
      clearTimeout(retry)
      if (!disposed) retry = setTimeout(connect, 30000)
    }
    listener.onDisConnect = () => {
      if (current.current) endCall()
    }
    listener.onIncomingCall = async (_, call) => {
      if (disposed || current.current || AppState.currentState !== 'active' || call.isVideoCall
          || !/^dr[a-f0-9]{32}$/.test(call.from)) {
        // A second device must not reject the call for the foreground recipient.
        call.clean()
        return
      }
      current.current = call
      const events = new StringeeCallListener()
      events.onChangeSignalingState = (_, state) => {
        if (current.current !== call) return
        if (state === 'ended' || state === 'busy') {
          clearCall(call)
          call.clean()
        }
        if (state === 'answered') {
          if (ringing.current) clearTimeout(ringing.current)
          Vibration.cancel()
          setStatus('talking')
        }
      }
      events.onChangeMediaState = (_, state) => {
        if (current.current !== call || !answering.current) return
        if (state === 'connected') {
          if (ringing.current) clearTimeout(ringing.current)
          setStatus('talking')
        } else {
          setStatus('connecting')
          if (ringing.current) clearTimeout(ringing.current)
          ringing.current = setTimeout(endCall, 15000)
        }
      }
      events.onHandleOnAnotherDevice = () => {
        clearCall(call)
        call.clean()
      }
      call.setListener(events)
      ringing.current = setTimeout(() => {
        if (current.current === call) {
          clearCall(call)
          call.clean()
        }
      }, 45000)
      try {
        const invite = await verifyIncomingCall(call.from)
        if (current.current !== call) return
        if (ringing.current) clearTimeout(ringing.current)
        ringing.current = setTimeout(endCall, 45000)
        await call.initAnswer()
        if (current.current !== call) return
        setDoctor(invite.doctorName)
        Vibration.vibrate([0, 500, 1200], true)
      } catch {
        if (current.current === call) {
          clearCall(call)
          call.clean()
        }
      }
    }
    client.setListener(listener)
    void connect()
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && !client.isConnected) void connect()
      if (state === 'background') endCall()
    })
    return () => {
      disposed = true
      clearTimeout(retry)
      subscription.remove()
      endCall()
      client.unregisterEvents()
      client.disconnect()
    }
  }, [clearCall, endCall])

  async function answer() {
    const call = current.current
    if (!call || answering.current) return
    answering.current = true
    Vibration.cancel()
    setStatus('connecting')
    try {
      if (Platform.OS === 'android') {
        const mic = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
        const permissions = await PermissionsAndroid.requestMultiple(
          Platform.Version >= 31 ? [mic, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] : [mic],
        )
        if (current.current !== call) return
        if (permissions[mic] !== PermissionsAndroid.RESULTS.GRANTED) {
          answering.current = false
          endCall()
          Alert.alert('Chưa bật micrô', 'Bác hãy cho phép E-Care dùng micrô để nói chuyện với bác sĩ.')
          return
        }
      }
      if (current.current === call) await call.answer()
    } catch {
      if (current.current !== call) return
      endCall()
      Alert.alert('Không nghe máy được', 'Bác hãy kiểm tra mạng và quyền dùng micrô.')
    }
  }

  if (!doctor) return null
  return (
    <Modal visible transparent onRequestClose={endCall}>
      <View style={styles.overlay}>
        <View style={styles.panel}>
          <Text style={styles.title}>Bác sĩ {doctor}</Text>
          <Text style={styles.status}>
            {status === 'ringing' ? 'Đang gọi cho bác' : status === 'connecting' ? 'Đang kết nối…' : 'Đang trò chuyện'}
          </Text>
          {status === 'ringing' && (
            <Pressable accessibilityRole="button" style={styles.accept} onPress={answer}>
              <Text style={styles.label}>Nghe máy</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" style={styles.end} onPress={endCall}>
            <Text style={styles.label}>{status === 'ringing' ? 'Từ chối' : 'Kết thúc'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#14213dbb', justifyContent: 'center', padding: 22 },
  panel: { backgroundColor: 'white', borderRadius: 24, padding: 24, gap: 16 },
  title: { fontSize: 26, textAlign: 'center', color: '#14213d', fontWeight: '700' },
  status: { fontSize: 20, textAlign: 'center', color: '#45556b', marginBottom: 10 },
  accept: { backgroundColor: '#087649', padding: 18, borderRadius: 16 },
  end: { backgroundColor: '#b42318', padding: 18, borderRadius: 16 },
  label: { color: 'white', fontSize: 22, fontWeight: '700', textAlign: 'center' },
})
