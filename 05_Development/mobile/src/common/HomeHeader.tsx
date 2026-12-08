import { Ionicons } from '@expo/vector-icons'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useAuth } from '../auth/auth-context'
import { Avatar } from '../components/Avatar'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'

/** Blue greeting band at the top of the home screens, with a logout button (temporary place until Profile is built). */
export function HomeHeader() {
  const { t } = useI18n()
  const { user, logout } = useAuth()
  if (!user) return null
  return (
    <View style={styles.band}>
      <Avatar name={user.fullName} size={44} />
      <View style={styles.text}>
        <Text style={styles.greeting}>
          {t('home.greeting')}, {user.fullName}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.logout')} onPress={logout} style={styles.logout}>
        <Ionicons name="log-out-outline" size={20} color={colors.textOnPrimary} />
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primary,
    padding: 16,
    paddingBottom: 28,
  },
  text: { flex: 1 },
  greeting: { color: colors.textOnPrimary, fontSize: 18, fontWeight: '800' },
  logout: { padding: 8, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.18)' },
})
