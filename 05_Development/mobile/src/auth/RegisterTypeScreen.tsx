import { Ionicons } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { AuthShell } from '../components/AuthShell'
import { colors, radius } from '../components/theme'
import type { GuestRoutes } from '../navigation/routes'

interface Choice {
  route: 'RegisterElderly' | 'RegisterFamily'
  icon: keyof typeof Ionicons.glyphMap
  title: string
  hint: string
}

const CHOICES: Choice[] = [
  { route: 'RegisterElderly', icon: 'person-outline', title: 'Tôi là người cao tuổi', hint: 'Tự theo dõi sức khỏe, uống thuốc và đặt lịch khám' },
  { route: 'RegisterFamily', icon: 'people-outline', title: 'Tôi là người nhà', hint: 'Theo dõi và chăm sóc người thân từ xa' },
]

/** UC-08 Register Account, first screen (mock-up DK_ChonLoai): who is registering. */
export function RegisterTypeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<GuestRoutes>>()

  return (
    <AuthShell
      title="ĐĂNG KÝ TÀI KHOẢN"
      onBack={() => navigation.goBack()}
      footerLabel="Bạn đã có tài khoản? Đăng nhập ngay"
      onFooterPress={() => navigation.navigate('Login')}
    >
      <Text style={styles.question}>Bạn đăng ký với tư cách nào?</Text>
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
            <Text style={styles.cardTitle}>{choice.title}</Text>
            <Text style={styles.cardHint}>{choice.hint}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>
      ))}
      <Text style={styles.note}>Bạn có thể liên kết với người thân sau khi đăng ký.</Text>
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
