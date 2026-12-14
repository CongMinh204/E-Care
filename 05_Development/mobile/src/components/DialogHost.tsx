import { Ionicons } from '@expo/vector-icons'
import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { registerDialogListener, type DialogPayload, type DialogTone } from './dialogs'
import { colors, radius } from './theme'

const TONE_META: Record<
  DialogTone,
  { icon: keyof typeof Ionicons.glyphMap; iconBg: string; iconColor: string; btnBg: string }
> = {
  success: {
    icon: 'checkmark-circle',
    iconBg: '#dcfce7',
    iconColor: '#15803d',
    btnBg: '#15803d',
  },
  danger: {
    icon: 'alert-circle',
    iconBg: '#fee2e2',
    iconColor: '#dc2626',
    btnBg: '#dc2626',
  },
  warning: {
    icon: 'warning',
    iconBg: '#fef3c7',
    iconColor: '#d97706',
    btnBg: '#d97706',
  },
  info: {
    icon: 'information-circle',
    iconBg: '#dbeafe',
    iconColor: colors.primary,
    btnBg: colors.primary,
  },
}

/** Global centered E-Care modal host for showNotice() and confirmAction() across Web, iOS, and Android. */
export function DialogHost() {
  const [queue, setQueue] = useState<DialogPayload[]>([])

  useEffect(() => {
    return registerDialogListener((payload) => {
      setQueue((prev) => [...prev, payload])
    })
  }, [])

  const current = queue[0] ?? null
  if (!current) return null

  const tone = TONE_META[current.tone]

  const dismiss = (invokeOk = false) => {
    const done = current
    setQueue((prev) => prev.slice(1))
    if (invokeOk && done.kind === 'notice') {
      done.onOk?.()
    }
  }

  const handleConfirm = () => {
    const done = current
    setQueue((prev) => prev.slice(1))
    if (done.kind === 'confirm') {
      done.onConfirm()
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => dismiss(current.kind === 'notice')}
    >
      <Pressable
        style={styles.backdrop}
        onPress={() => dismiss(current.kind === 'notice')}
      >
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={[styles.iconWrap, { backgroundColor: tone.iconBg }]}>
            <Ionicons name={tone.icon} size={30} color={tone.iconColor} />
          </View>

          <Text style={styles.title}>{current.title}</Text>
          {!!current.message && <Text style={styles.message}>{current.message}</Text>}

          {current.kind === 'confirm' ? (
            <View style={styles.btnRow}>
              <Pressable
                style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                onPress={() => dismiss(false)}
              >
                <Text style={styles.cancelText}>{current.cancelLabel}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: tone.btnBg },
                  pressed && styles.pressed,
                ]}
                onPress={handleConfirm}
              >
                <Text style={styles.primaryText}>{current.confirmLabel}</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              style={({ pressed }) => [
                styles.primaryBtnFull,
                { backgroundColor: tone.btnBg },
                pressed && styles.pressed,
              ]}
              onPress={() => dismiss(true)}
            >
              <Text style={styles.primaryText}>{current.okLabel}</Text>
            </Pressable>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 10,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 20,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnFull: {
    width: '100%',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  pressed: {
    opacity: 0.85,
  },
})
