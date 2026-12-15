import { Ionicons } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native'
import { useEffect, useState } from 'react'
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
import { requestPasswordReset, resetPassword } from '../api/common/auth'
import { ErrorBox } from '../components/ErrorBox'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'

// Same rule as the back end (BR-22): 8+ characters, an uppercase letter, a number, a special character.
const PASSWORD_RULE = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/
// The back end allows a new code after this many seconds.
const RESEND_SECONDS = 60

type Step = 'request' | 'reset' | 'done'

/** UC-03 Reset Password: ask for a code (email or SMS), then enter the code and a new password. */
export function ForgotPasswordScreen() {
  const navigation = useNavigation()

  const [step, setStep] = useState<Step>('request')
  const [identifier, setIdentifier] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string | null>(null) // checked on the phone
  const [apiCode, setApiCode] = useState<string | null>(null) // returned by the back end
  const [submitting, setSubmitting] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0) // time before "send again" works

  // Count down once per second while the wait is running.
  useEffect(() => {
    if (secondsLeft <= 0) return
    const timer = setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft])

  const clearErrors = () => {
    setFormError(null)
    setApiCode(null)
  }

  // Ask for a code (first time, or "send again").
  const sendCode = async () => {
    if (!identifier.trim()) {
      setFormError('Vui lòng nhập email hoặc số điện thoại.')
      return
    }
    setSubmitting(true)
    clearErrors()
    try {
      await requestPasswordReset(identifier.trim())
      setStep('reset')
      setSecondsLeft(RESEND_SECONDS)
    } catch (error) {
      setApiCode(error instanceof ApiError ? error.code : 'UNKNOWN')
    } finally {
      setSubmitting(false)
    }
  }

  const submitReset = async () => {
    if (!otp.trim() || !password) {
      setFormError('Vui lòng nhập mã xác nhận và mật khẩu mới.')
      return
    }
    if (!PASSWORD_RULE.test(password)) {
      setFormError('Mật khẩu ít nhất 8 ký tự, gồm chữ hoa, số và ký tự đặc biệt.')
      return
    }
    if (password !== confirm) {
      setFormError('Mật khẩu nhập lại không khớp.')
      return
    }
    setSubmitting(true)
    clearErrors()
    try {
      await resetPassword(identifier.trim(), otp.trim(), password)
      setStep('done')
    } catch (error) {
      setApiCode(error instanceof ApiError ? error.code : 'UNKNOWN')
    } finally {
      setSubmitting(false)
    }
  }

  const backToLogin = () => navigation.goBack()

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={styles.logo}>
              <Ionicons name="key-outline" size={32} color={colors.primary} />
            </View>
            <Text style={styles.appName}>Quên mật khẩu</Text>
          </View>

          <View style={styles.sheet}>
            <Text style={styles.hint}>{step === 'request' ? 'Nhập email hoặc số điện thoại của tài khoản để nhận mã xác nhận.' : 'Nếu tài khoản hợp lệ, mã xác nhận 6 chữ số đã được gửi. Mã có hiệu lực 10 phút.'}</Text>

            {step === 'request' && (
              <>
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
                    returnKeyType="done"
                    editable={!submitting}
                    onSubmitEditing={sendCode}
                  />
                </View>
                {formError && <Text style={styles.error}>{formError}</Text>}
                {apiCode && <ErrorBox code={apiCode} />}
                <PrimaryButton
                  label={submitting ? 'Đang gửi...' : 'Gửi mã'}
                  onPress={sendCode}
                  busy={submitting}
                  style={styles.submit}
                />
              </>
            )}

            {step === 'reset' && (
              <>
                <Text style={styles.label}>Mã xác nhận</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.input}
                    value={otp}
                    onChangeText={setOtp}
                    placeholder="Nhập mã 6 chữ số"
                    placeholderTextColor={colors.disabledText}
                    keyboardType="number-pad"
                    maxLength={6}
                    textContentType="oneTimeCode"
                    editable={!submitting}
                  />
                </View>

                <Text style={styles.label}>Mật khẩu mới</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholderTextColor={colors.disabledText}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    textContentType="newPassword"
                    editable={!submitting}
                  />
                  <Pressable accessibilityRole="button" onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={colors.textMuted}
                    />
                  </Pressable>
                </View>

                <Text style={styles.label}>Nhập lại mật khẩu mới</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.input}
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholderTextColor={colors.disabledText}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    textContentType="newPassword"
                    returnKeyType="done"
                    editable={!submitting}
                    onSubmitEditing={submitReset}
                  />
                </View>
                <Text style={styles.rule}>Mật khẩu ít nhất 8 ký tự, gồm chữ hoa, số và ký tự đặc biệt.</Text>

                {formError && <Text style={styles.error}>{formError}</Text>}
                {apiCode && <ErrorBox code={apiCode} />}
                <PrimaryButton
                  label={submitting ? 'Đang đổi...' : 'Đổi mật khẩu'}
                  onPress={submitReset}
                  busy={submitting}
                  style={styles.submit}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={sendCode}
                  disabled={submitting || secondsLeft > 0}
                  style={styles.resend}
                >
                  <Text style={[styles.link, (submitting || secondsLeft > 0) && styles.linkOff]}>
                    {secondsLeft > 0 ? `Gửi lại mã sau ${secondsLeft}s` : 'Gửi lại mã'}
                  </Text>
                </Pressable>
              </>
            )}

            {step === 'done' && (
              <>
                <View style={styles.info}>
                  <Text style={styles.infoText}>Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.</Text>
                </View>
                <PrimaryButton label="Quay lại đăng nhập" onPress={backToLogin} style={styles.submit} />
              </>
            )}

            {step !== 'done' && (
              <Pressable accessibilityRole="button" onPress={backToLogin} style={styles.resend}>
                <Text style={styles.link}>Quay lại đăng nhập</Text>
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
  appName: { color: colors.textOnPrimary, fontSize: 26, fontWeight: '800' },
  sheet: {
    flex: 1,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 24,
    gap: 8,
  },
  hint: { fontSize: 14, color: colors.textMuted, marginBottom: 8 },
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
  rule: { fontSize: 13, color: colors.textMuted },
  error: { color: colors.danger, fontSize: 14 },
  submit: { marginTop: 12 },
  resend: { alignSelf: 'center', marginTop: 12, padding: 4 },
  link: { color: colors.primary, fontWeight: '600' },
  linkOff: { color: colors.disabledText },
  info: { backgroundColor: colors.successSoft, borderRadius: radius.md, padding: 12 },
  infoText: { color: colors.success, fontSize: 14 },
})
