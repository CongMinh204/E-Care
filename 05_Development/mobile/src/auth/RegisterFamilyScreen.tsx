import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { AuthShell } from '../components/AuthShell'
import { FormField } from '../components/FormField'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors } from '../components/theme'
import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { GuestRoutes } from '../navigation/routes'
import { isCccd, isEmail, isPhone } from './registerRules'

/** UC-08 Register Account, family member, step 1/2 (mock-up DK_NguoiNha): personal information. */
export function RegisterFamilyScreen() {
  const { t } = useI18n()
  const navigation = useNavigation<NativeStackNavigationProp<GuestRoutes>>()
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [cccd, setCccd] = useState('')
  const [address, setAddress] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)

  const next = () => {
    let problem: MessageKey | null = null
    if (!fullName.trim() || !phone || !email.trim() || !cccd || !address.trim()) problem = 'register.err.required'
    else if (!isPhone(phone)) problem = 'register.err.phone'
    else if (!isEmail(email.trim())) problem = 'register.err.email'
    else if (!isCccd(cccd)) problem = 'register.err.cccd'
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
      title={t('register.title.family')}
      onBack={() => navigation.goBack()}
      footerLabel={t('register.haveAccount')}
      onFooterPress={() => navigation.navigate('Login')}
    >
      <Text style={styles.step}>{t('register.step').replace('{n}', '1')}</Text>
      <FormField label={t('register.fullName')} value={fullName} onChangeText={setFullName} icon="person-outline" />
      <FormField
        label={t('register.phone')}
        value={phone}
        onChangeText={(text) => setPhone(text.replace(/\D/g, ''))}
        icon="call-outline"
        keyboardType="phone-pad"
        maxLength={10}
        showCounter
      />
      <FormField
        label={t('register.email')}
        value={email}
        onChangeText={setEmail}
        icon="mail-outline"
        keyboardType="email-address"
      />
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
        label={t('register.address')}
        placeholder={t('register.addressPlaceholder')}
        value={address}
        onChangeText={setAddress}
        icon="location-outline"
      />

      {error && <Text style={styles.error}>{t(error)}</Text>}
      <PrimaryButton label={t('register.next')} onPress={next} style={styles.submit} />
    </AuthShell>
  )
}

const styles = StyleSheet.create({
  step: { fontSize: 14, fontWeight: '700', color: colors.primary },
  error: { color: colors.danger, fontSize: 14 },
  submit: { marginTop: 12 },
})
