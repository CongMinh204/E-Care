import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'

interface LogoutDialogProps {
  visible: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Confirmation before logging out (mock-up Chung_DangXuat). Works on the phone and on the web. */
export function LogoutDialog({ visible, busy, onConfirm, onCancel }: LogoutDialogProps) {
  const { t } = useI18n()
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <Text style={styles.title}>{t('logout.title')}</Text>
          <Text style={styles.message}>{t('logout.message')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onConfirm}
            disabled={busy}
            style={[styles.confirm, busy && styles.busy]}
          >
            <Text style={styles.confirmText}>{t('logout.confirm')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.stay}>
            <Text style={styles.stayText}>{t('logout.stay')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(16,38,74,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 360, backgroundColor: colors.card, borderRadius: radius.xl, padding: 22, gap: 10 },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  message: { fontSize: 15, lineHeight: 22, color: colors.textMuted, marginBottom: 6 },
  confirm: { backgroundColor: colors.danger, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center' },
  busy: { opacity: 0.5 },
  confirmText: { color: colors.textOnPrimary, fontSize: 16, fontWeight: '700' },
  stay: { paddingVertical: 12, alignItems: 'center' },
  stayText: { color: colors.textMuted, fontSize: 16, fontWeight: '700' },
})
