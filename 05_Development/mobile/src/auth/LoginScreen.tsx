import { Ionicons } from '@expo/vector-icons'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ApiError } from '../api/client'
import { ErrorBox } from '../components/ErrorBox'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import type { GuestRoutes } from '../navigation/routes'
import { useAuth } from './auth-context'

/** UC-01 Login (mock-up Chung_DangNhap). After login the navigator shows the screens of the user's role. */
export function LoginScreen() {
  const { login } = useAuth()
  const navigation = useNavigation<NativeStackNavigationProp<GuestRoutes>>()
  const params = useRoute<RouteProp<GuestRoutes, 'Login'>>().params
  const [identifier, setIdentifier] = useState(params?.phone ?? '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)

  const submit = async () => {
    if (!identifier.trim() || !password) {
      setMissing(true)
      return
    }
    setMissing(false)
    setErrorCode(null)
    setSubmitting(true)
    try {
      await login(identifier.trim(), password)
      // The navigator switches to the role's screens; this screen is unmounted.
    } catch (error) {
      setErrorCode(error instanceof ApiError ? error.code : 'UNKNOWN')
      setSubmitting(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={styles.logo}>
              <Ionicons name="heart-outline" size={34} color={colors.primary} />
            </View>
            <Text style={styles.appName}>E-Care</Text>
            <Text style={styles.tagline}>Chăm sóc người cao tuổi, an tâm từ xa</Text>
          </View>

          <View style={styles.sheet}>
            <Text style={styles.title}>Đăng nhập</Text>

            <Text style={styles.label}>Email hoặc số điện thoại</Text>
            <View style={styles.inputRow}>
              <Ionicons name="person-outline" size={18} color={colors.textMuted} />
              <TextInput
                style={styles.input}
                value={identifier}
                onChangeText={setIdentifier}
                placeholder="Nhập email hoặc số điện thoại"
                placeholderTextColor={colors.disabledText}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                returnKeyType="next"
              />
            </View>

            <Text style={styles.label}>Mật khẩu</Text>
            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Nhập mật khẩu"
                placeholderTextColor={colors.disabledText}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                textContentType="password"
                returnKeyType="done"
                onSubmitEditing={submit}
              />
              <Pressable accessibilityRole="button" onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('ForgotPassword')}
              style={styles.forgotButton}
            >
              <Text style={styles.forgot}>Quên mật khẩu?</Text>
            </Pressable>

            {params?.registered && <Text style={styles.registered}>Đăng ký thành công. Hãy đăng nhập bằng số điện thoại và mật khẩu vừa tạo.</Text>}
            {missing && <Text style={styles.missing}>Vui lòng nhập email/số điện thoại và mật khẩu</Text>}
            {errorCode && <ErrorBox code={errorCode} />}

            <PrimaryButton
              label={submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
              onPress={submit}
              busy={submitting}
              style={styles.submit}
            />
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('RegisterType')}>
              <Text style={styles.register}>Chưa có tài khoản? Đăng ký</Text>
            </Pressable>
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
  header: { alignItems: 'center', paddingTop: 40, paddingBottom: 32, gap: 6 },
  logo: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  appName: { color: colors.textOnPrimary, fontSize: 28, fontWeight: '800' },
  tagline: { color: colors.textOnPrimary, opacity: 0.9, fontSize: 14 },
  sheet: {
    flex: 1,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 24,
    gap: 8,
  },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 8 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: 8 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
  },
  input: { flex: 1, paddingVertical: 12, fontSize: 16, color: colors.text },
  forgotButton: { alignSelf: 'flex-end', marginTop: 4 },
  forgot: { color: colors.primary, fontWeight: '600' },
  registered: { color: colors.success, fontSize: 14 },
  missing: { color: colors.danger, fontSize: 14 },
  submit: { marginTop: 12 },
  register: { textAlign: 'center', color: colors.primary, fontWeight: '600', marginTop: 16 },
})
