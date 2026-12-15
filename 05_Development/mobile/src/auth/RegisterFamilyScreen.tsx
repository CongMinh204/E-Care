import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { AuthShell } from '../components/AuthShell'
import { FormField } from '../components/FormField'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors } from '../components/theme'
import type { GuestRoutes } from '../navigation/routes'
import { isCccd, isEmail, isPhone } from './registerRules'

/** UC-08 Register Account, family member, step 1/2 (mock-up DK_NguoiNha): personal information. */
export function RegisterFamilyScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<GuestRoutes>>()
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [cccd, setCccd] = useState('')
  const [address, setAddress] = useState('')
  const [error, setError] = useState<string | null>(null)

  const next = () => {
    let problem: string | null = null
    if (!fullName.trim() || !phone || !email.trim() || !cccd || !address.trim()) problem = 'Vui lòng nhập đủ thông tin.'
    else if (!isPhone(phone)) problem = 'Số điện thoại phải có đúng 10 chữ số.'
    else if (!isEmail(email.trim())) problem = 'Email không hợp lệ.'
    else if (!isCccd(cccd)) problem = 'Số CCCD phải có đúng 12 chữ số.'
    setError(problem)
    if (problem) return

    navigation.navigate('RegisterPassword', {
      step1: {
        accountType: 'FAMILY_MEMBER',
        fullName: fullName.trim(),
        phone,
        cccd,
        email: email.trim(),
        address: address.trim(),
      },
    })
  }

  return (
    <AuthShell
      title="ĐĂNG KÝ NGƯỜI NHÀ"
      onBack={() => navigation.goBack()}
      footerLabel="Bạn đã có tài khoản? Đăng nhập ngay"
      onFooterPress={() => navigation.navigate('Login')}
    >
      <Text style={styles.step}>{`Bước 1/2`}</Text>
      <FormField label="Họ và tên" value={fullName} onChangeText={setFullName} icon="person-outline" />
      <FormField
        label="Số điện thoại"
        value={phone}
        onChangeText={(text) => setPhone(text.replace(/\D/g, ''))}
        icon="call-outline"
        keyboardType="phone-pad"
        maxLength={10}
        showCounter
      />
      <FormField
        label="Email"
        value={email}
        onChangeText={setEmail}
        icon="mail-outline"
        keyboardType="email-address"
      />
      <FormField
        label="Số CCCD"
        placeholder="Số CCCD (12 chữ số)"
        value={cccd}
        onChangeText={(text) => setCccd(text.replace(/\D/g, ''))}
        icon="card-outline"
        keyboardType="number-pad"
        maxLength={12}
        showCounter
      />
      <FormField
        label="Địa chỉ"
        placeholder="Địa chỉ (số nhà, đường, quận)"
        value={address}
        onChangeText={setAddress}
        icon="location-outline"
      />

      {error && <Text style={styles.error}>{error}</Text>}
      <PrimaryButton label="Tiếp tục" onPress={next} style={styles.submit} />
    </AuthShell>
  )
}

const styles = StyleSheet.create({
  step: { fontSize: 14, fontWeight: '700', color: colors.primary },
  error: { color: colors.danger, fontSize: 14 },
  submit: { marginTop: 12 },
})
