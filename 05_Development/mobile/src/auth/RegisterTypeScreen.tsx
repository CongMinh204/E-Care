import { Ionicons } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { AuthShell } from '../components/AuthShell'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { GuestRoutes } from '../navigation/routes'

interface Choice {
  route: 'RegisterElderly' | 'RegisterFamily'
  icon: keyof typeof Ionicons.glyphMap
  title: MessageKey
  hint: MessageKey
}

const CHOICES: Choice[] = [
  { route: 'RegisterElderly', icon: 'person-outline', title: 'register.type.elderly', hint: 'register.type.elderlyHint' },
  { route: 'RegisterFamily', icon: 'people-outline', title: 'register.type.family', hint: 'register.type.familyHint' },
]

/** UC-08 Register Account, first screen (mock-up DK_ChonLoai): who is registering. */
export function RegisterTypeScreen() {
  const { t } = useI18n()
  const navigation = useNavigation<NativeStackNavigationProp<GuestRoutes>>()

  return (
    <AuthShell
      title={t('register.title')}
      onBack={() => navigation.goBack()}
      footerLabel={t('register.haveAccount')}
      onFooterPress={() => navigation.navigate('Login')}
    >
      <Text style={styles.question}>{t('register.type.title')}</Text>
      {CHOICES.map((choice) => (
        <Pressable
          key={choice.route}
          accessibilityRole="button"
          onPress={() => navigation.navigate(choice.route)}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        >
          <View style={styles.icon}>
            <Ionicons name={choice.icon} size={26} color={colors.primary} />
          </View>
          <View style={styles.texts}>
            <Text style={styles.cardTitle}>{t(choice.title)}</Text>
            <Text style={styles.cardHint}>{t(choice.hint)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>
      ))}
      <Text style={styles.note}>{t('register.type.note')}</Text>
    </AuthShell>
  )
}

const styles = StyleSheet.create({
  question: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.primarySoft },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  cardHint: { fontSize: 14, color: colors.textMuted },
  note: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginTop: 8 },
})
