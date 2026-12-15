import { Ionicons } from '@expo/vector-icons'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '../api/client'
import { register } from '../api/common/auth'
import { AuthShell } from '../components/AuthShell'
import { ErrorBox } from '../components/ErrorBox'
import { FormField } from '../components/FormField'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors } from '../components/theme'
import type { GuestRoutes } from '../navigation/routes'
import type { RegisterInput } from '../types/auth'
import { PASSWORD_RULE, isEmail } from './registerRules'

/**
 * UC-08 Register Account, step 2/2 (mock-up DK_NguoiCaoTuoi2 and DK_NguoiNha2): password and terms,
 * then the account is created. An elderly user may add an email (optional); a family member gave it in step 1.
 */
export function RegisterPasswordScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<GuestRoutes>>()
  const { step1 } = useRoute<RouteProp<GuestRoutes, 'RegisterPassword'>>().params
  const isElderly = step1.accountType === 'ELDERLY'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [formError, setFormError] = useState<string | null>(null) // checked on the phone
  const [apiCode, setApiCode] = useState<string | null>(null) // returned by the back end
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    let problem: string | null = null
    if (!password || !confirm) problem = 'Vui lòng nhập đủ thông tin.'
    else if (isElderly && email.trim() && !isEmail(email.trim())) problem = 'Email không hợp lệ.'
    else if (!PASSWORD_RULE.test(password)) problem = 'Mật khẩu chưa đủ mạnh. Cần từ 8 ký tự, có chữ hoa, số và ký tự đặc biệt.'
    else if (password !== confirm) problem = 'Mật khẩu nhập lại không khớp.'
    else if (!accepted) problem = 'Bạn cần đồng ý với điều khoản sử dụng.'
    setFormError(problem)
    setApiCode(null)
    if (problem) return

    const input: RegisterInput =
      step1.accountType === 'ELDERLY'
        ? {
            accountType: 'ELDERLY',
            fullName: step1.fullName,
            phone: step1.phone,
            email: email.trim() || undefined,
            cccd: step1.cccd,
            password,
            acceptTerms: accepted,
            dateOfBirth: step1.dateOfBirth,
            gender: step1.gender,
          }
        : {
            accountType: 'FAMILY_MEMBER',
            fullName: step1.fullName,
            phone: step1.phone,
            email: step1.email,
            cccd: step1.cccd,
            password,
            acceptTerms: accepted,
            address: step1.address,
          }

    setSubmitting(true)
    try {
      await register(input)
      // Back to the login screen, which shows a success note and fills in the phone number.
      navigation.reset({ index: 0, routes: [{ name: 'Login', params: { registered: true, phone: step1.phone } }] })
    } catch (error) {
      setApiCode(error instanceof ApiError ? error.code : 'UNKNOWN')
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="TẠO MẬT KHẨU"
      onBack={() => navigation.goBack()}
      footerLabel="Bạn đã có tài khoản? Đăng nhập ngay"
      onFooterPress={() => navigation.navigate('Login')}
    >
      <Text style={styles.step}>{`Bước 2/2`}</Text>
      {isElderly && (
        <FormField
          label="Email (không bắt buộc)"
          value={email}
          onChangeText={setEmail}
          icon="mail-outline"
          keyboardType="email-address"
          editable={!submitting}
        />
      )}
      <FormField
        label="Mật khẩu"
        value={password}
        onChangeText={setPassword}
        icon="lock-closed-outline"
        secure
        editable={!submitting}
      />
      <FormField
        label="Nhập lại mật khẩu"
        value={confirm}
        onChangeText={setConfirm}
        icon="lock-closed-outline"
        secure
        editable={!submitting}
      />
      <Text style={styles.rule}>
        Mật khẩu từ 8 ký tự, có chữ hoa, số và ký tự đặc biệt.
        {!isElderly && ` Sau khi đăng ký, bạn liên kết với người cao tuổi bằng số điện thoại của họ.`}
      </Text>

      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted }}
        onPress={() => setAccepted((v) => !v)} style={styles.terms}>
        <Ionicons name={accepted ? 'checkbox' : 'square-outline'} size={24} color={colors.primary} />
        <Text style={styles.termsText}>Tôi đồng ý với điều khoản sử dụng</Text>
      </Pressable>

      {formError && <Text style={styles.error}>{formError}</Text>}
      {apiCode && <ErrorBox code={apiCode} />}
      <PrimaryButton
        label={submitting ? 'Đang đăng ký...' : 'Đăng ký'}
        onPress={submit}
        busy={submitting}
        style={styles.submit}
      />
    </AuthShell>
  )
}

const styles = StyleSheet.create({
  step: { fontSize: 14, fontWeight: '700', color: colors.primary },
  rule: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  terms: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  termsText: { fontSize: 15, color: colors.text, flex: 1 },
  error: { color: colors.danger, fontSize: 14 },
  submit: { marginTop: 12 },
})
