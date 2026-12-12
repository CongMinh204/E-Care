import { Ionicons } from '@expo/vector-icons'
import { Alert, Pressable, StyleSheet } from 'react-native'
import { useAuth } from '../auth/auth-context'
import { colors, radius } from './theme'

/**
 * Logout icon for the blue header of the elderly and family home screens
 * (temporary place until the Profile screen is built).
 */
export function LogoutButton() {
  const { user, logout } = useAuth()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Đăng xuất"
      onPress={() => Alert.alert(user?.fullName ?? 'Tài khoản', 'Xác nhận đăng xuất?', [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Đăng xuất', style: 'destructive', onPress: logout },
      ])}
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
