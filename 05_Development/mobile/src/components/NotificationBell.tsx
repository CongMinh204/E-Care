import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { fetchNotifications } from '../api/common/notifications'
import { useI18n } from '../i18n/context'
import { colors, radius } from './theme'

/** How often the unread count is refreshed while the screen with the bell is open. */
const REFRESH_MS = 20_000

/**
 * Bell with the number of unread notifications (UC-47). Opens the Notifications screen, which every mobile
 * navigator registers. "onPrimary" sits on the blue header of the home screens, "onLight" in a white header.
 */
export function NotificationBell({ variant = 'onPrimary' }: { variant?: 'onPrimary' | 'onLight' }) {
  const { t } = useI18n()
  const navigation = useNavigation()
  const [unread, setUnread] = useState(0)
  const [focused, setFocused] = useState(false)

  const load = useCallback(() => {
    fetchNotifications(1)
      .then((list) => setUnread(list.unreadCount))
      .catch(() => undefined) // the bell stays as it was; the screen itself shows errors
  }, [])

  // Reload when the screen comes back into view (for example after reading notifications).
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      load()
      return () => setFocused(false)
    }, [load]),
  )

  useEffect(() => {
    if (!focused) return
    const id = setInterval(load, REFRESH_MS)
    return () => clearInterval(id)
  }, [focused, load])

  const light = variant === 'onLight'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `${t('notif.open')} (${unread})` : t('notif.open')}
      hitSlop={8}
      onPress={() => navigation.navigate('Notifications' as never)}
      style={light ? styles.light : styles.button}
    >
      <Ionicons name="notifications-outline" size={22} color={light ? colors.text : colors.textOnPrimary} />
      {unread > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { padding: 12, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.18)' },
  light: { padding: 8, marginRight: 4 },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
})
