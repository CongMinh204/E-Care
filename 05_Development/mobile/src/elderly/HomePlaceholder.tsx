import { Ionicons } from '@expo/vector-icons'
import { useNavigation, type NavigationProp } from '@react-navigation/native'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'
import type { AppointmentRoutes } from '../navigation/routes'
import { HomeHeader } from '../components/HomeHeader'

/**
 * Temporary home screen for the elderly user and family members: the real home (vitals, medication, alerts)
 * belongs to other modules. It only shows the greeting and a shortcut to the appointment screens.
 */
export function HomePlaceholder() {
  const { t } = useI18n()
  const navigation = useNavigation<NavigationProp<AppointmentRoutes>>()
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView style={styles.screen}>
        <HomeHeader />
        <View style={styles.content}>
          <Pressable
            accessibilityRole="button"
            style={styles.shortcut}
            onPress={() => navigation.navigate('Appointments', undefined)}
          >
            <View style={styles.icon}>
              <Ionicons name="calendar-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.title}>{t('home.appointmentsShortcut')}</Text>
              <Text style={styles.hint}>{t('home.appointmentsShortcutHint')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
          <Text style={styles.muted}>{t('common.comingSoon')}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primary },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 16, marginTop: -12 },
  shortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted },
  muted: { color: colors.textMuted, textAlign: 'center' },
})
