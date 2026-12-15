import { useFocusEffect } from '@react-navigation/native'
import { useCallback, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import {
  acceptFamilyLink,
  fetchFamilyLinks,
  rejectFamilyLink,
  removeFamilyLink,
  sendFamilyLinkRequest,
  type FamilyLinkGroup,
  type FamilyLinkItem,
} from '../api/common/familyLinks'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/auth-context'
import { Avatar } from '../components/Avatar'
import { confirmAction, showNotice } from '../components/dialogs'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { errorKey } from '../i18n/errors'

const ELDERLY_RELATIONSHIP_PRESETS = ['Con trai', 'Con gái', 'Vợ / Chồng', 'Cháu', 'Anh / Chị / Em']
const FAMILY_RELATIONSHIP_PRESETS = ['Bố', 'Mẹ', 'Ông', 'Bà', 'Chú / Bác', 'Cô / Dì', 'Vợ / Chồng']

const YOUNGER_TERMS = new Set(['con', 'con trai', 'con gái', 'con dâu', 'con rể', 'cháu', 'cháu trai', 'cháu gái'])
const ELDER_TERMS = new Set(['bố', 'ba', 'cha', 'mẹ', 'má', 'ông', 'bà', 'ông nội', 'bà nội', 'ông ngoại', 'bà ngoại', 'chú', 'bác', 'chú / bác', 'cô', 'dì', 'cô / dì'])

function formatRelationshipLabel(relationship: string, isElderly: boolean): string {
  const clean = relationship.trim()
  const lower = clean.toLowerCase()
  if (!isElderly && YOUNGER_TERMS.has(lower)) {
    return `Người thân (bạn là ${clean})`
  }
  if (isElderly && ELDER_TERMS.has(lower)) {
    return `Người thân (gọi bạn là ${clean})`
  }
  return clean
}

/** ND_LienKet (Elderly) & NN_LienKet (Family Member) — UC-09, UC-11, BR-02. */
export function FamilyLinksScreen() {
  const { user } = useAuth()
  const isElderly = user?.role === 'ELDERLY'

  const [data, setData] = useState<FamilyLinkGroup | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [phone, setPhone] = useState('')
  const [relationship, setRelationship] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [actionId, setActionId] = useState<number | null>(null)
  const [formMsg, setFormMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [topBanner, setTopBanner] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const res = await fetchFamilyLinks()
      setData(res)
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.code : 'UNKNOWN')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  const onRefresh = () => {
    setRefreshing(true)
    void load()
  }

  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const handleSend = async () => {
    const trimmedPhone = phone.trim()
    const trimmedRel = relationship.trim()
    if (!trimmedPhone) {
      setFormMsg({ ok: false, text: 'Vui lòng nhập số điện thoại.' })
      return
    }
    if (!/^[0-9+\-\s]{8,15}$/.test(trimmedPhone)) {
      setFormMsg({ ok: false, text: 'Số điện thoại không đúng định dạng.' })
      return
    }
    if (!trimmedRel) {
      setFormMsg({ ok: false, text: 'Vui lòng chọn hoặc nhập mối quan hệ.' })
      return
    }

    setSubmitting(true)
    setFormMsg(null)
    setTopBanner(null)
    try {
      await sendFamilyLinkRequest({ phone: trimmedPhone, relationship: trimmedRel })
      setPhone('')
      setRelationship('')
      setFormMsg({ ok: true, text: 'Đã gửi yêu cầu liên kết. Chờ đối phương xác nhận.' })
      await load()
    } catch (e) {
      const text = e instanceof ApiError ? errorKey(e.code) : 'Có lỗi xảy ra, vui lòng thử lại'
      setFormMsg({ ok: false, text })
    } finally {
      setSubmitting(false)
    }
  }

  const handleAccept = async (item: FamilyLinkItem) => {
    setActionId(item.id)
    setTopBanner(null)
    try {
      await acceptFamilyLink(item.id)
      setTopBanner({ ok: true, text: `Đã chấp nhận liên kết với ${item.counterpartName}.` })
      await load()
    } catch (e) {
      showNotice('Lỗi', e instanceof ApiError ? errorKey(e.code) : 'Có lỗi xảy ra, vui lòng thử lại')
    } finally {
      setActionId(null)
    }
  }

  const confirmReject = (item: FamilyLinkItem) => {
    confirmAction(
      'Từ chối yêu cầu liên kết',
      `Bạn có chắc muốn từ chối yêu cầu liên kết từ ${item.counterpartName}?`,
      () => {
        void (async () => {
          setActionId(item.id)
          setTopBanner(null)
          try {
            await rejectFamilyLink(item.id)
            setTopBanner({ ok: true, text: `Đã từ chối yêu cầu từ ${item.counterpartName}.` })
            await load()
          } catch (e) {
            showNotice('Lỗi', e instanceof ApiError ? errorKey(e.code) : 'Có lỗi xảy ra, vui lòng thử lại')
          } finally {
            setActionId(null)
          }
        })()
      },
      'Từ chối',
    )
  }

  const confirmRemove = (item: FamilyLinkItem, isAccepted: boolean) => {
    confirmAction(
      isAccepted ? 'Hủy liên kết' : 'Hủy yêu cầu',
      isAccepted
        ? `Bạn có chắc muốn hủy liên kết với ${item.counterpartName}? Sau khi hủy, người thân sẽ không còn xem được dữ liệu hoặc đặt dịch vụ.`
        : `Hủy yêu cầu liên kết đã gửi đến ${item.counterpartName}?`,
      () => {
        void (async () => {
          setActionId(item.id)
          setTopBanner(null)
          try {
            await removeFamilyLink(item.id)
            setTopBanner({
              ok: true,
              text: isAccepted
                ? `Đã hủy liên kết với ${item.counterpartName}.`
                : `Đã hủy yêu cầu gửi đến ${item.counterpartName}.`,
            })
            await load()
          } catch (e) {
            showNotice('Lỗi', e instanceof ApiError ? errorKey(e.code) : 'Có lỗi xảy ra, vui lòng thử lại')
          } finally {
            setActionId(null)
          }
        })()
      },
      'Xác nhận',
    )
  }

  if (loading && !data) return <LoadingView />
  if (loadError && !data) return <ErrorBox code={loadError} onRetry={load} />

  const incoming = data?.incomingPending ?? []
  const outgoing = data?.outgoingPending ?? []
  const accepted = data?.accepted ?? []

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {topBanner && (
          <View style={[styles.msgBox, topBanner.ok ? styles.msgOk : styles.msgErr]}>
            <Text style={[styles.msgText, topBanner.ok ? styles.msgTextOk : styles.msgTextErr]}>
              {topBanner.text}
            </Text>
          </View>
        )}

        {/* 1. Incoming requests — only shown when there are pending incoming requests */}
        {incoming.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Yêu cầu liên kết đến bạn</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{incoming.length} mới</Text>
              </View>
            </View>
            {incoming.map((item) => (
              <View key={item.id} style={styles.card}>
                <View style={styles.row}>
                  <Avatar name={item.counterpartName} size={42} />
                  <View style={styles.info}>
                    <Text style={styles.name}>{item.counterpartName}</Text>
                    <Text style={styles.meta}>
                      {formatRelationshipLabel(item.relationship, isElderly)} · {item.counterpartPhone}
                    </Text>
                  </View>
                </View>
                <View style={styles.actionRow}>
                  <Pressable
                    style={[styles.btnPrimary, actionId === item.id && styles.btnDisabled]}
                    disabled={actionId === item.id}
                    onPress={() => handleAccept(item)}
                  >
                    <Text style={styles.btnPrimaryText}>Chấp nhận</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btnSecondary, actionId === item.id && styles.btnDisabled]}
                    disabled={actionId === item.id}
                    onPress={() => confirmReject(item)}
                  >
                    <Text style={styles.btnSecondaryText}>Từ chối</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* 2. Send request form */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Gửi yêu cầu liên kết</Text>
          <View style={styles.card}>
            <Text style={styles.label}>
              {isElderly ? 'Số điện thoại người thân' : 'Số điện thoại người cao tuổi'}{' '}
              <Text style={styles.requiredMark}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="Ví dụ: 0900000002"
              keyboardType="phone-pad"
              maxLength={20}
            />

            <Text style={styles.label}>
              {isElderly ? 'Người thân là gì của bạn?' : 'Người cao tuổi là gì của bạn?'}{' '}
              <Text style={styles.requiredMark}>*</Text>
            </Text>
            <View style={styles.presetRow}>
              {(isElderly ? ELDERLY_RELATIONSHIP_PRESETS : FAMILY_RELATIONSHIP_PRESETS).map((preset) => {
                const active = relationship.trim() === preset
                return (
                  <Pressable
                    key={preset}
                    style={[styles.presetChip, active && styles.presetChipActive]}
                    onPress={() => setRelationship(preset)}
                  >
                    <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                      {preset}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
            <TextInput
              style={styles.input}
              value={relationship}
              onChangeText={setRelationship}
              placeholder={
                isElderly
                  ? 'Hoặc nhập mối quan hệ khác (vd: Con dâu, Cháu ngoại)...'
                  : 'Hoặc nhập mối quan hệ khác (vd: Bố vợ, Mẹ chồng)...'
              }
              maxLength={50}
            />

            {formMsg && (
              <View style={[styles.msgBox, formMsg.ok ? styles.msgOk : styles.msgErr]}>
                <Text style={[styles.msgText, formMsg.ok ? styles.msgTextOk : styles.msgTextErr]}>
                  {formMsg.text}
                </Text>
              </View>
            )}

            <PrimaryButton
              label={submitting ? 'Đang gửi...' : 'Gửi yêu cầu'}
              busy={submitting}
              onPress={handleSend}
            />
            <Text style={styles.hint}>Người kia cần chấp nhận thì liên kết mới có hiệu lực.</Text>
          </View>
        </View>

        {/* 3. Outgoing pending requests */}
        {outgoing.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Đang chờ chấp nhận</Text>
            {outgoing.map((item) => (
              <View key={item.id} style={styles.card}>
                <View style={styles.row}>
                  <Avatar name={item.counterpartName} size={40} />
                  <View style={styles.info}>
                    <Text style={styles.name}>{item.counterpartName}</Text>
                    <Text style={styles.meta}>
                      {formatRelationshipLabel(item.relationship, isElderly)} · {item.counterpartPhone}
                    </Text>
                  </View>
                  <View style={styles.pillAmber}>
                    <Text style={styles.pillAmberText}>Chờ xác nhận</Text>
                  </View>
                </View>
                <Pressable
                  style={styles.linkDangerBtn}
                  disabled={actionId === item.id}
                  onPress={() => confirmRemove(item, false)}
                >
                  <Text style={styles.linkDangerText}>Hủy yêu cầu</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* 4. Accepted links */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {isElderly ? 'Người thân đã liên kết' : 'Người cao tuổi đã liên kết'}
          </Text>
          {accepted.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                {isElderly
                  ? 'Chưa có người thân nào được liên kết.'
                  : 'Chưa có người cao tuổi nào được liên kết.'}
              </Text>
            </View>
          ) : (
            accepted.map((item) => (
              <View key={item.id} style={styles.card}>
                <View style={styles.row}>
                  <Avatar name={item.counterpartName} size={42} />
                  <View style={styles.info}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name}>{item.counterpartName}</Text>
                      {item.primaryContact && (
                        <View style={styles.pillPrimary}>
                          <Text style={styles.pillPrimaryText}>Liên hệ chính</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.meta}>
                      {formatRelationshipLabel(item.relationship, isElderly)} · {item.counterpartPhone}
                    </Text>
                  </View>
                  <View style={styles.pillGreen}>
                    <Text style={styles.pillGreenText}>Đã liên kết</Text>
                  </View>
                </View>
                <Pressable
                  style={styles.linkDangerBtn}
                  disabled={actionId === item.id}
                  onPress={() => confirmRemove(item, true)}
                >
                  <Text style={styles.linkDangerText}>Hủy liên kết</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 20, paddingBottom: 40 },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  countBadge: {
    backgroundColor: colors.danger,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countBadgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  emptyText: { fontSize: 15, color: colors.textMuted, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  info: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { fontSize: 14, color: colors.textMuted },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  requiredMark: { color: '#dc2626', fontWeight: '700' },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  presetChipActive: { backgroundColor: '#dbeafe', borderColor: colors.primary },
  presetChipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  presetChipTextActive: { color: colors.primary, fontWeight: '700' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text,
  },
  hint: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  actionRow: { flexDirection: 'row', gap: 10 },
  btnPrimary: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  btnPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  btnSecondary: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: radius.md,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnSecondaryText: { color: colors.text, fontWeight: '600', fontSize: 16 },
  btnDisabled: { opacity: 0.5 },
  pillGreen: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillGreenText: { color: '#15803d', fontSize: 13, fontWeight: '700' },
  pillAmber: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillAmberText: { color: '#b45309', fontSize: 13, fontWeight: '700' },
  pillPrimary: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pillPrimaryText: { color: '#1d4ed8', fontSize: 13, fontWeight: '700' },
  linkDangerBtn: { alignSelf: 'flex-end', paddingVertical: 6, paddingHorizontal: 8 },
  linkDangerText: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  msgBox: { borderRadius: radius.md, padding: 12 },
  msgOk: { backgroundColor: '#dcfce7' },
  msgErr: { backgroundColor: '#fee2e2' },
  msgText: { fontSize: 14, fontWeight: '600' },
  msgTextOk: { color: '#166534' },
  msgTextErr: { color: '#991b1b' },
})
