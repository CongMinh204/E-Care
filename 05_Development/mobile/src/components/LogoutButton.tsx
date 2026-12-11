import { Ionicons } from '@expo/vector-icons'
import { Pressable, StyleSheet } from 'react-native'
import { useAuth } from '../auth/auth-context'
import { useI18n } from '../i18n/context'
import { colors, radius } from './theme'

/**
 * Logout icon for the blue header of the elderly and family home screens
 * (temporary place until the Profile screen is built).
 */
export function LogoutButton() {
  const { t } = useI18n()
  const { logout } = useAuth()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.logout')}
      onPress={logout}
      hitSlop={8}
      style={styles.button}
    >
      <Ionicons name="log-out-outline" size={22} color={colors.textOnPrimary} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { padding: 12, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.18)' },
})
