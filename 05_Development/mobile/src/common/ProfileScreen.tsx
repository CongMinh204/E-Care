import { GENDER_LABEL, ROLE_BADGE, roleSubText } from '../i18n/labels'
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
import type { Profile } from '../types/profile'
import { LogoutDialog } from './LogoutDialog'

/** "1952-03-12" -> "12/03/1952". */
export const showDate = (iso: string) => iso.split('-').reverse().join('/')

/**
 * Personal profile (mock-up Chung_HoSo, Chung_HoSoNguoiNha, Chung_HoSoNhanVien) for an older adult,
 * a family member and a caregiver, with the logout button (Chung_DangXuat).
 */
export function ProfileScreen() {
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
  const badge = ROLE_BADGE[role]
  const sub = roleSubText(role, linked)
  const notUpdated = 'Chưa cập nhật'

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
          <Text style={styles.cardTitle}>THÔNG TIN CÁ NHÂN</Text>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('EditProfile')} hitSlop={8}>
            <Text style={styles.edit}>Sửa</Text>
          </Pressable>
        </View>
        <Info label="Họ và tên" value={user.fullName} />
        <Info label="Số điện thoại (dùng để đăng nhập)" value={user.phone} />
        {(isElderly || isFamily) && <Info label="CCCD" value={user.cccd} />}
        {isElderly && personal?.dateOfBirth && (
          <Info
            label="Ngày sinh"
            value={`${showDate(personal.dateOfBirth)} · ${`${String(ageFrom(personal.dateOfBirth))} tuổi`}`}
          />
        )}
        {isElderly && (
          <Info
            label="Giới tính"
            value={personal?.gender ? GENDER_LABEL[personal.gender] : notUpdated}
          />
        )}
        {(isElderly || isFamily) && <Info label="Địa chỉ" value={personal?.address || notUpdated} />}
        <Info
          label={isElderly ? 'Email' : 'Email (nhận mã khôi phục mật khẩu)'}
          value={user.email || notUpdated}
        />
        {role === 'CAREGIVER' && <Info label="Vai trò" value="Người chăm sóc · do trung tâm cấp" />}
      </Card>

      <Card style={styles.menu}>
        {(isElderly || isFamily) && (
          <MenuRow
            icon="people-outline"
            label="Người thân liên kết"
            value={`${String(linked)} người đã liên kết`}
            onPress={() => navigation.navigate('FamilyLinks')}
          />
        )}
        <MenuRow icon="log-out-outline" label="Đăng xuất" danger onPress={() => setConfirmLogout(true)} />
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
