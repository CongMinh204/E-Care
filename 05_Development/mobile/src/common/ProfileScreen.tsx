import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { useCallback, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { fetchProfile } from '../api/common/profile'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/auth-context'
import { Avatar } from '../components/Avatar'
import { Card } from '../components/Card'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { ageFrom } from '../components/dates'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { Profile } from '../types/profile'
import { LogoutDialog } from './LogoutDialog'

/** "1952-03-12" -> "12/03/1952". */
export const showDate = (iso: string) => iso.split('-').reverse().join('/')

/**
 * Personal profile (mock-up Chung_HoSo, Chung_HoSoNguoiNha, Chung_HoSoNhanVien) for an older adult,
 * a family member and a caregiver, with the logout button (Chung_DangXuat).
 */
export function ProfileScreen() {
  const { t, language, setLanguage } = useI18n()
  const { logout } = useAuth()
  const navigation = useNavigation<any>()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [confirmLogout, setConfirmLogout] = useState(false)

  const load = useCallback(async () => {
    setErrorCode(null)
    try {
      setProfile(await fetchProfile())
    } catch (e) {
      setErrorCode(e instanceof ApiError ? e.code : 'UNKNOWN')
    }
  }, [])

  // Reloads when the screen comes back from the edit screen.
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  if (!profile) {
    return errorCode ? (
      <View style={styles.errorWrap}>
        <ErrorBox code={errorCode} onRetry={load} />
      </View>
    ) : (
      <LoadingView />
    )
  }

  const { user, personal } = profile
  const role = user.role
  const isElderly = role === 'ELDERLY'
  const isFamily = role === 'FAMILY_MEMBER'
  const linked = personal?.linkedCount ?? 0
  const badge = t(`profile.badge.${role}` as MessageKey)
  const sub = t(`profile.sub.${role}` as MessageKey).replace('{n}', String(linked))
  const notUpdated = t('profile.notUpdated')

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.top}>
        <Avatar name={user.fullName} size={72} />
        <Text style={styles.name}>{user.fullName}</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
        <Text style={styles.sub}>{sub}</Text>
      </View>

      <Card>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>{t('profile.info')}</Text>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('EditProfile')} hitSlop={8}>
            <Text style={styles.edit}>{t('profile.edit')}</Text>
          </Pressable>
        </View>
        <Info label={t('profile.fullName')} value={user.fullName} />
        <Info label={t('profile.phone')} value={user.phone} />
        {(isElderly || isFamily) && <Info label={t('profile.cccd')} value={user.cccd} />}
        {isElderly && personal?.dateOfBirth && (
          <Info
            label={t('profile.dob')}
            value={`${showDate(personal.dateOfBirth)} · ${t('profile.yearsOld').replace('{n}', String(ageFrom(personal.dateOfBirth)))}`}
          />
        )}
        {isElderly && (
          <Info
            label={t('profile.gender')}
            value={personal?.gender ? t(`register.gender.${personal.gender}` as MessageKey) : notUpdated}
          />
        )}
        {(isElderly || isFamily) && <Info label={t('profile.address')} value={personal?.address || notUpdated} />}
        <Info
          label={isElderly ? t('profile.email') : t('profile.emailRecovery')}
          value={user.email || notUpdated}
        />
        {role === 'CAREGIVER' && <Info label={t('profile.role')} value={t('profile.roleCaregiver')} />}
      </Card>

      <Card style={styles.menu}>
        {(isElderly || isFamily) && (
          <MenuRow
            icon="people-outline"
            label={t('profile.linked')}
            value={t('profile.linkedCount').replace('{n}', String(linked))}
            onPress={() => navigation.navigate('FamilyLinks')}
          />
        )}
        <MenuRow
          icon="language-outline"
          label={t('profile.language')}
          value={t('profile.languageName')}
          onPress={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
        />
        <MenuRow icon="log-out-outline" label={t('logout.confirm')} danger onPress={() => setConfirmLogout(true)} />
      </Card>

      <LogoutDialog
        visible={confirmLogout}
        onConfirm={() => {
          setConfirmLogout(false)
          void logout()
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </ScrollView>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  )
}

interface MenuRowProps {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  value?: string
  danger?: boolean
  onPress: () => void
}

function MenuRow({ icon, label, value, danger, onPress }: MenuRowProps) {
  const color = danger ? colors.danger : colors.text
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.menuRow}>
      <Ionicons name={icon} size={22} color={danger ? colors.danger : colors.primary} />
      <Text style={[styles.menuLabel, { color }]}>{label}</Text>
      {value && <Text style={styles.menuValue}>{value}</Text>}
      {!danger && <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14 },
  errorWrap: { flex: 1, padding: 16, backgroundColor: colors.background },
  top: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  name: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 6, textAlign: 'center' },
  badge: { backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  badgeText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  sub: { color: colors.textMuted, fontSize: 14 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, color: colors.textMuted },
  edit: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  info: { paddingVertical: 8, gap: 2, borderTopWidth: 1, borderTopColor: colors.border },
  infoLabel: { fontSize: 13, color: colors.textMuted },
  infoValue: { fontSize: 16, fontWeight: '600', color: colors.text },
  menu: { paddingVertical: 4 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  menuLabel: { flex: 1, fontSize: 16, fontWeight: '600' },
  menuValue: { fontSize: 14, color: colors.textMuted, borderRadius: radius.sm },
})
