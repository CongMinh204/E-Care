import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { AuthShell } from '../components/AuthShell'
import { FormField } from '../components/FormField'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { GuestRoutes } from '../navigation/routes'
import { formatBirthInput, isCccd, isPhone, parseBirthDate } from './registerRules'

type Gender = 'FEMALE' | 'MALE' | 'OTHER'
const GENDERS: Gender[] = ['FEMALE', 'MALE', 'OTHER']

/** UC-08 Register Account, older adult, step 1/2 (mock-up DK_NguoiCaoTuoi): personal information. */
export function RegisterElderlyScreen() {
  const { t } = useI18n()
  const navigation = useNavigation<NativeStackNavigationProp<GuestRoutes>>()
  const [fullName, setFullName] = useState('')
  const [birth, setBirth] = useState('')
  const [gender, setGender] = useState<Gender | null>(null)
  const [cccd, setCccd] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)

  const next = () => {
    const dateOfBirth = parseBirthDate(birth)
    let problem: MessageKey | null = null
    if (!fullName.trim() || !birth || !cccd || !phone) problem = 'register.err.required'
    else if (!dateOfBirth) problem = 'register.err.dob'
    else if (!gender) problem = 'register.err.gender'
    else if (!isCccd(cccd)) problem = 'register.err.cccd'
    else if (!isPhone(phone)) problem = 'register.err.phone'
    setError(problem)
    if (problem || !dateOfBirth || !gender) return

    navigation.navigate('RegisterPassword', {
      step1: { accountType: 'ELDERLY', fullName: fullName.trim(), phone, cccd, dateOfBirth, gender },
    })
  }

  return (
    <AuthShell
      title={t('register.title.elderly')}
      onBack={() => navigation.goBack()}
      footerLabel={t('register.haveAccount')}
      onFooterPress={() => navigation.navigate('Login')}
    >
      <Text style={styles.step}>{t('register.step').replace('{n}', '1')}</Text>
      <FormField label={t('register.fullName')} value={fullName} onChangeText={setFullName} icon="person-outline" />
      <FormField
        label={t('register.dob')}
        placeholder={t('register.dobPlaceholder')}
        value={birth}
        onChangeText={(text) => setBirth(formatBirthInput(text))}
        icon="calendar-outline"
        keyboardType="number-pad"
        maxLength={10}
        showCounter
      />

      <Text style={styles.label}>{t('register.gender')}</Text>
      <View style={styles.genders}>
        {GENDERS.map((item) => (
          <Pressable
            key={item}
            accessibilityRole="button"
            onPress={() => setGender(item)}
            style={[styles.gender, gender === item && styles.genderOn]}
          >
            <Text style={[styles.genderText, gender === item && styles.genderTextOn]}>
              {t(`register.gender.${item}` as MessageKey)}
            </Text>
          </Pressable>
        ))}
      </View>

      <FormField
        label={t('register.cccd')}
        placeholder={t('register.cccdPlaceholder')}
        value={cccd}
        onChangeText={(text) => setCccd(text.replace(/\D/g, ''))}
        icon="card-outline"
        keyboardType="number-pad"
        maxLength={12}
        showCounter
      />
      <FormField
        label={t('register.phone')}
        value={phone}
        onChangeText={(text) => setPhone(text.replace(/\D/g, ''))}
        icon="call-outline"
        keyboardType="phone-pad"
        maxLength={10}
        showCounter
      />

      {error && <Text style={styles.error}>{t(error)}</Text>}
      <PrimaryButton label={t('register.next')} onPress={next} style={styles.submit} />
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
