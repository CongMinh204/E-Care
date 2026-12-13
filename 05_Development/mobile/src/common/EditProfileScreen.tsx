import { Ionicons } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '../api/client'
import { fetchProfile, updateProfile } from '../api/common/profile'
import { formatBirthInput, isEmail, parseBirthDate } from '../auth/registerRules'
import { useAuth } from '../auth/auth-context'
import { ErrorBox } from '../components/ErrorBox'
import { FormField } from '../components/FormField'
import { LoadingView } from '../components/LoadingView'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { errorKey, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { Gender, Profile, UpdateProfileInput } from '../types/profile'
import { showDate } from './ProfileScreen'

const GENDERS: Gender[] = ['FEMALE', 'MALE', 'OTHER']

/**
 * Edit profile (mock-up Chung_SuaHoSo). Phone and CCCD are locked. Everyone edits the name and email;
 * an older adult also edits date of birth, gender and address; a family member also edits the address.
 * An older adult may leave the email empty; a family member and a caregiver may not.
 */
export function EditProfileScreen() {
  const { t } = useI18n()
  const { updateUser } = useAuth()
  const navigation = useNavigation()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [birth, setBirth] = useState('')
  const [gender, setGender] = useState<Gender | null>(null)
  const [address, setAddress] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchProfile()
      .then((p) => {
        setProfile(p)
        setFullName(p.user.fullName)
        setEmail(p.user.email ?? '')
        setBirth(p.personal?.dateOfBirth ? showDate(p.personal.dateOfBirth) : '')
        setGender(p.personal?.gender ?? null)
        setAddress(p.personal?.address ?? '')
      })
      .catch((e) => setLoadError(e instanceof ApiError ? e.code : 'UNKNOWN'))
  }, [])

  if (!profile) {
    return loadError ? (
      <View style={styles.errorWrap}>
        <ErrorBox code={loadError} />
      </View>
    ) : (
      <LoadingView />
    )
  }

  const role = profile.user.role
  const isElderly = role === 'ELDERLY'
  const isFamily = role === 'FAMILY_MEMBER'

  const save = async () => {
    const input: UpdateProfileInput = { fullName: fullName.trim() }
    let problem: MessageKey | null = null
    const mail = email.trim()

    if (!input.fullName) problem = 'profile.err.name'
    else if (!mail && !isElderly) problem = 'profile.err.emailRequired'
    else if (mail && !isEmail(mail)) problem = 'register.err.email'
    input.email = mail

    if (!problem && isElderly) {
      const dateOfBirth = parseBirthDate(birth)
      if (!dateOfBirth) problem = 'register.err.dob'
      else if (!gender) problem = 'register.err.gender'
      else {
        input.dateOfBirth = dateOfBirth
        input.gender = gender
        input.address = address.trim()
      }
    }
    if (!problem && isFamily) {
      if (!address.trim()) problem = 'profile.err.address'
      else input.address = address.trim()
    }
    if (problem) {
      setError(t(problem))
      return
    }

    setError(null)
    setSaving(true)
    try {
      const saved = await updateProfile(input)
      updateUser(saved.user)
      navigation.goBack()
    } catch (e) {
      setError(t(e instanceof ApiError ? errorKey(e.code) : 'error.UNKNOWN'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.hint}>{t('profile.lockedHint')}</Text>

        <FormField label={t('profile.fullName')} value={fullName} onChangeText={setFullName} icon="person-outline" />
        <LockedField label={t('profile.phone')} value={profile.user.phone} />
        {(isElderly || isFamily) && <LockedField label={t('profile.cccd')} value={profile.user.cccd} />}

        {isElderly && (
          <>
            <FormField
              label={t('profile.dob')}
              placeholder={t('register.dobPlaceholder')}
              value={birth}
              onChangeText={(text) => setBirth(formatBirthInput(text))}
              icon="calendar-outline"
              keyboardType="number-pad"
              maxLength={10}
            />
            <Text style={styles.label}>{t('profile.gender')}</Text>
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
          </>
        )}

        {(isElderly || isFamily) && (
          <FormField label={t('profile.address')} value={address} onChangeText={setAddress} icon="location-outline" />
        )}
        <FormField
          label={isElderly ? t('register.emailOptional') : t('profile.email')}
          placeholder="ten@example.com"
          value={email}
          onChangeText={setEmail}
          icon="mail-outline"
          keyboardType="email-address"
        />

        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label={saving ? t('profile.saving') : t('profile.save')}
          onPress={save}
          busy={saving}
        />
        <Pressable accessibilityRole="button" onPress={() => navigation.goBack()} style={styles.cancel}>
          <Text style={styles.cancelText}>{t('profile.cancel')}</Text>
        </Pressable>
      </View>
    </View>
  )
}

/** A grey field with a lock: the user cannot change it. */
function LockedField({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.lockedWrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.locked}>
        <Text style={styles.lockedText}>{value}</Text>
        <Ionicons name="lock-closed-outline" size={18} color={colors.disabledText} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card },
  content: { padding: 16, gap: 6 },
  errorWrap: { flex: 1, padding: 16 },
  hint: { fontSize: 14, color: colors.textMuted, lineHeight: 20, marginBottom: 4 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: 8 },
  lockedWrap: { gap: 6 },
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.disabled,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  lockedText: { fontSize: 16, color: colors.textMuted },
  genders: { flexDirection: 'row', gap: 10 },
  gender: { flex: 1, alignItems: 'center', paddingVertical: 12, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  genderOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  genderText: { fontSize: 15, color: colors.text },
  genderTextOn: { color: colors.primary, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 14, marginTop: 8 },
  footer: { padding: 16, gap: 4, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
  cancel: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { color: colors.textMuted, fontSize: 16, fontWeight: '700' },
})
