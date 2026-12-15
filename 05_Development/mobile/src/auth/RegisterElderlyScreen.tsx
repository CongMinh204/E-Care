import { GENDER_LABEL } from '../i18n/labels'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { AuthShell } from '../components/AuthShell'
import { FormField } from '../components/FormField'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import type { GuestRoutes } from '../navigation/routes'
import { formatBirthInput, isCccd, isPhone, parseBirthDate } from './registerRules'

type Gender = 'FEMALE' | 'MALE' | 'OTHER'
const GENDERS: Gender[] = ['FEMALE', 'MALE', 'OTHER']

/** UC-08 Register Account, older adult, step 1/2 (mock-up DK_NguoiCaoTuoi): personal information. */
export function RegisterElderlyScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<GuestRoutes>>()
  const [fullName, setFullName] = useState('')
  const [birth, setBirth] = useState('')
  const [gender, setGender] = useState<Gender | null>(null)
  const [cccd, setCccd] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)

  const next = () => {
    const dateOfBirth = parseBirthDate(birth)
    let problem: string | null = null
    if (!fullName.trim() || !birth || !cccd || !phone) problem = 'Vui lòng nhập đủ thông tin.'
    else if (!dateOfBirth) problem = 'Ngày sinh không hợp lệ (dd/mm/yyyy).'
    else if (!gender) problem = 'Vui lòng chọn giới tính.'
    else if (!isCccd(cccd)) problem = 'Số CCCD phải có đúng 12 chữ số.'
    else if (!isPhone(phone)) problem = 'Số điện thoại phải có đúng 10 chữ số.'
    setError(problem)
    if (problem || !dateOfBirth || !gender) return

    navigation.navigate('RegisterPassword', {
      step1: { accountType: 'ELDERLY', fullName: fullName.trim(), phone, cccd, dateOfBirth, gender },
    })
  }

  return (
    <AuthShell
      title="ĐĂNG KÝ NGƯỜI CAO TUỔI"
      onBack={() => navigation.goBack()}
      footerLabel="Bạn đã có tài khoản? Đăng nhập ngay"
      onFooterPress={() => navigation.navigate('Login')}
    >
      <Text style={styles.step}>{`Bước 1/2`}</Text>
      <FormField label="Họ và tên" value={fullName} onChangeText={setFullName} icon="person-outline" />
      <FormField
        label="Ngày sinh"
        placeholder="Ngày sinh (dd/mm/yyyy)"
        value={birth}
        onChangeText={(text) => setBirth(formatBirthInput(text))}
        icon="calendar-outline"
        keyboardType="number-pad"
        maxLength={10}
        showCounter
      />

      <Text style={styles.label}>Giới tính</Text>
      <View style={styles.genders}>
        {GENDERS.map((item) => (
          <Pressable
            key={item}
            accessibilityRole="button"
            onPress={() => setGender(item)}
            style={[styles.gender, gender === item && styles.genderOn]}
          >
            <Text style={[styles.genderText, gender === item && styles.genderTextOn]}>
              {GENDER_LABEL[item]}
            </Text>
          </Pressable>
        ))}
      </View>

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
        label="Số điện thoại"
        value={phone}
        onChangeText={(text) => setPhone(text.replace(/\D/g, ''))}
        icon="call-outline"
        keyboardType="phone-pad"
        maxLength={10}
        showCounter
      />

      {error && <Text style={styles.error}>{error}</Text>}
      <PrimaryButton label="Tiếp tục" onPress={next} style={styles.submit} />
    </AuthShell>
  )
}

const styles = StyleSheet.create({
  step: { fontSize: 14, fontWeight: '700', color: colors.primary },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: 8 },
  genders: { flexDirection: 'row', gap: 10 },
  gender: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  genderOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  genderText: { fontSize: 15, color: colors.text },
  genderTextOn: { color: colors.primary, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 14 },
  submit: { marginTop: 12 },
})
