import { Ionicons } from '@expo/vector-icons'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useI18n } from '../i18n/context'
import { colors, radius } from './theme'

interface AuthShellProps {
  /** Small uppercase title under the app name, e.g. "ĐĂNG KÝ NGƯỜI NHÀ". */
  title: string
  onBack?: () => void
  /** Text link at the bottom, e.g. "Bạn đã có tài khoản? Đăng nhập ngay". */
  footerLabel?: string
  onFooterPress?: () => void
  children: ReactNode
}

/** Blue header + white sheet shared by the registration screens (mock-up DK_*). */
export function AuthShell({ title, onBack, footerLabel, onFooterPress, children }: AuthShellProps) {
  const { t } = useI18n()

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            {onBack && (
              <Pressable accessibilityRole="button" onPress={onBack} hitSlop={12} style={styles.back}>
                <Ionicons name="chevron-back" size={26} color={colors.textOnPrimary} />
              </Pressable>
            )}
            <View style={styles.logo}>
              <Ionicons name="heart-outline" size={30} color={colors.primary} />
            </View>
            <Text style={styles.appName}>{t('app.name')}</Text>
            <Text style={styles.title}>{title}</Text>
          </View>

          <View style={styles.sheet}>
            {children}
            {footerLabel && (
              <Pressable accessibilityRole="button" onPress={onFooterPress} style={styles.footer}>
                <Text style={styles.footerText}>{footerLabel}</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primary },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  header: { alignItems: 'center', paddingTop: 24, paddingBottom: 28, gap: 4 },
  back: { position: 'absolute', left: 16, top: 24 },
  logo: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  appName: { color: colors.textOnPrimary, fontSize: 24, fontWeight: '800' },
  title: { color: colors.textOnPrimary, opacity: 0.9, fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  sheet: {
    flex: 1,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 24,
    gap: 8,
  },
  footer: { alignSelf: 'center', marginTop: 16, padding: 4 },
  footerText: { color: colors.primary, fontWeight: '600' },
})
