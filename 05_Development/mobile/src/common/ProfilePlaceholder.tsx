import { StyleSheet, Text, View } from 'react-native'
import { useAuth } from '../auth/auth-context'
import { Avatar } from '../components/Avatar'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors } from '../components/theme'
import { useI18n } from '../i18n/context'

/** Temporary profile tab for nurses and caregivers: name and logout only. */
export function ProfilePlaceholder() {
  const { t } = useI18n()
  const { user, logout } = useAuth()
  return (
    <View style={styles.container}>
      {user && <Avatar name={user.fullName} size={72} />}
      <Text style={styles.name}>{user?.fullName}</Text>
      <Text style={styles.muted}>{t('common.comingSoon')}</Text>
      <PrimaryButton label={t('common.logout')} onPress={logout} style={styles.button} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.background },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  muted: { color: colors.textMuted },
  button: { alignSelf: 'stretch', marginTop: 12 },
})
