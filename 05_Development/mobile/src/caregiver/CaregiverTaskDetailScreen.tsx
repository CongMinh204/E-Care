import { Ionicons } from '@expo/vector-icons'
import { useCallback, useEffect, useState } from 'react'
import {
  KeyboardAvoidingView,
  Linking,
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
  checkInCaregiverTask,
  checkOutCaregiverTask,
  fetchCaregiverTaskDetail,
  saveCaregiverTaskResult,
  type CaregiverTaskDetail,
  type ContactPerson,
} from '../api/caregiver/tasks'
import { ApiError } from '../api/client'
import { confirmAction, showNotice } from '../components/dialogs'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { errorKey, useI18n } from '../i18n/context'

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`
}

function formatTimeOnly(iso: string | null | undefined): string {
  if (!iso) return '--:--'
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function formatRange(startIso: string, endIso: string): string {
  const s = new Date(startIso)
  const e = new Date(endIso)
  return `${pad2(s.getDate())}/${pad2(s.getMonth() + 1)}/${s.getFullYear()}, ${pad2(s.getHours())}:${pad2(
    s.getMinutes(),
  )} - ${pad2(e.getHours())}:${pad2(e.getMinutes())}`
}

function buildContactList(detail: CaregiverTaskDetail): ContactPerson[] {
  const contacts: ContactPerson[] = []
  const seenPhones = new Set<string>()
  const push = (name: string | null | undefined, phone: string | null | undefined, roleLabel: string) => {
    const cleanPhone = phone?.trim()
    if (!cleanPhone || seenPhones.has(cleanPhone)) return
    seenPhones.add(cleanPhone)
    contacts.push({ name: name?.trim() || roleLabel, phone: cleanPhone, roleLabel })
  }

  push(detail.patientName, detail.patientPhone, 'Người cao tuổi')
  if (detail.requesterPhone && detail.requesterPhone !== detail.patientPhone) {
    push(detail.requesterName, detail.requesterPhone, 'Người đặt dịch vụ')
  }
  for (const fm of detail.familyContacts ?? []) {
    push(fm.name, fm.phone, fm.roleLabel)
  }
  return contacts
}

/** CG_ThucHienCongViec — Caregiver task execution with two-way check-in/out confirmation (UC-32, UC-33). */
export function CaregiverTaskDetailScreen({ route }: any) {
  const taskId: number = route.params.taskId
  const { t } = useI18n()

  const [detail, setDetail] = useState<CaregiverTaskDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [taskResult, setTaskResult] = useState('')
  const [observations, setObservations] = useState('')
  const [optionalMeasurements, setOptionalMeasurements] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const syncForm = (d: CaregiverTaskDetail, preserveEdits = false) => {
    setDetail(d)
    if (!preserveEdits) {
      setTaskResult(d.taskResult ?? '')
      setObservations(d.observations ?? '')
      setOptionalMeasurements(d.optionalMeasurements ?? '')
    }
  }

  const load = useCallback(
    async (preserveEdits = false) => {
      setError(null)
      try {
        const d = await fetchCaregiverTaskDetail(taskId)
        syncForm(d, preserveEdits)
      } catch (e) {
        setError(e instanceof ApiError ? e.code : 'UNKNOWN')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [taskId],
  )

  useEffect(() => {
    void load(false)
  }, [load])

  const onRefresh = () => {
    setRefreshing(true)
    void load(true)
  }

  const callPhone = (phone: string) => {
    const digits = phone.replace(/[^0-9+]/g, '')
    if (!digits) return
    void Linking.openURL(`tel:${digits}`).catch(() => {
      showNotice('Số điện thoại liên hệ', `Bạn có thể gọi trực tiếp số: ${phone}`)
    })
  }

  const handleRequestCheckIn = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await checkInCaregiverTask(taskId)
      syncForm(updated, false)
      setFeedback({
        ok: true,
        text: 'Đã gửi yêu cầu Check-in. Vui lòng nhờ Người cao tuổi hoặc Người thân bấm xác nhận trên ứng dụng.',
      })
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const handleSaveResult = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await saveCaregiverTaskResult(taskId, {
        taskResult,
        observations,
        optionalMeasurements,
      })
      syncForm(updated, false)
      setFeedback({ ok: true, text: 'Đã lưu kết quả thực hiện.' })
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const executeRequestCheckOut = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      await saveCaregiverTaskResult(taskId, {
        taskResult,
        observations,
        optionalMeasurements,
      })
      const updated = await checkOutCaregiverTask(taskId)
      syncForm(updated, false)
      showNotice(
        'Đã gửi yêu cầu Check-out',
        'Hệ thống đã gửi báo cáo kết quả đến Người cao tuổi & gia đình. Công việc sẽ hoàn thành ngay khi gia đình bấm xác nhận.',
      )
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const handleCheckOut = () => {
    if (!taskResult.trim()) {
      setFeedback({ ok: false, text: 'Vui lòng nhập kết quả đã làm trước khi gửi yêu cầu check-out.' })
      return
    }
    confirmAction(
      'Gửi yêu cầu Check-out & Hoàn thành',
      'Hệ thống sẽ gửi kết quả bạn vừa ghi đến Người cao tuổi / Người thân để xác nhận hoàn thành công việc. Bạn muốn tiếp tục?',
      () => {
        void executeRequestCheckOut()
      },
      'Gửi yêu cầu',
    )
  }

  if (loading && !detail) return <LoadingView />
  if (error || !detail) return <ErrorBox code={error ?? 'UNKNOWN'} onRetry={() => load(false)} />

  const step = detail.status === 'Assigned' ? 1 : detail.status === 'In Progress' ? 2 : 3
  const isAssigned = detail.status === 'Assigned'
  const isInProgress = detail.status === 'In Progress'
  const isCompleted = detail.status === 'Completed'
  const waitingCheckInConfirm = isAssigned && detail.checkInRequestedAt != null
  const waitingCheckOutConfirm = isInProgress && detail.checkOutRequestedAt != null

  const services =
    detail.selectedServices && detail.selectedServices.length > 0
      ? detail.selectedServices
      : [detail.taskName]

  const contacts = buildContactList(detail)

  const healthNotes: string[] = []
  if (detail.activeChronicConditions.length > 0) {
    healthNotes.push(`Bệnh mãn tính: ${detail.activeChronicConditions.join(', ')}`)
  }
  if (detail.allergies) {
    healthNotes.push(`Dị ứng: ${detail.allergies}`)
  }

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
        {/* Stepper */}
        <View style={styles.stepper}>
          {['1. Check-in', '2. Thực hiện', '3. Check-out'].map((label, idx) => {
            const num = idx + 1
            const active = num <= step
            return (
              <View key={label} style={[styles.stepItem, active && styles.stepItemActive]}>
                <Text style={[styles.stepText, active && styles.stepTextActive]}>{label}</Text>
              </View>
            )
          })}
        </View>

        {feedback && (
          <View style={[styles.msgBox, feedback.ok ? styles.msgOk : styles.msgErr]}>
            <Text style={[styles.msgText, feedback.ok ? styles.msgTextOk : styles.msgTextErr]}>
              {feedback.text}
            </Text>
          </View>
        )}

        {/* Patient & task info */}
        <View style={styles.card}>
          <Text style={styles.serviceTitle}>{detail.taskName}</Text>
          {services.length > 1 && (
            <View style={styles.serviceChips}>
              {services.map((name, idx) => (
                <View key={`svc-${idx}`} style={styles.serviceChip}>
                  <Text style={styles.serviceChipText}>{name}</Text>
                </View>
              ))}
            </View>
          )}
          <Text style={styles.patientLine}>
            {detail.patientName}
            {detail.patientAge != null ? ` (${detail.patientAge} tuổi)` : ''} · {detail.patientCode}
          </Text>
          <Text style={styles.meta}>
            {formatRange(detail.preferredStart, detail.preferredEnd)}
            {detail.durationHours ? ` (${detail.durationHours} giờ)` : ''}
          </Text>
          {detail.estimatedCost != null && detail.estimatedCost > 0 && (
            <Text style={styles.costLine}>Tạm tính: {formatVnd(detail.estimatedCost)}</Text>
          )}
          {detail.patientAddress && <Text style={styles.meta}>Địa chỉ: {detail.patientAddress}</Text>}
        </View>

        {/* Contact phone numbers so caregiver can call if waiting for confirmation */}
        {contacts.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Số điện thoại liên hệ</Text>
            <Text style={styles.contactHint}>
              Liên hệ trực tiếp nếu cần hỗ trợ vào nhà hoặc nhắc xác nhận Check-in / Check-out.
            </Text>
            {contacts.map((c, idx) => (
              <View key={`${c.phone}-${idx}`} style={styles.contactRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactName}>{c.name}</Text>
                  <Text style={styles.meta}>
                    {c.roleLabel} · {c.phone}
                  </Text>
                </View>
                <Pressable
                  style={styles.callBtn}
                  onPress={() => c.phone && callPhone(c.phone)}
                >
                  <Ionicons name="call-outline" size={16} color="#fff" />
                  <Text style={styles.callBtnText}>Gọi</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* Request note & health notes */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Ghi chú của người yêu cầu</Text>
          <Text style={styles.bodyText}>{detail.requestNote || 'Không có ghi chú thêm.'}</Text>

          <View style={styles.healthWarn}>
            <View style={styles.healthWarnHeader}>
              <Ionicons name="warning-outline" size={18} color="#92400e" />
              <Text style={styles.healthWarnTitle}>Lưu ý sức khỏe</Text>
            </View>
            {healthNotes.length > 0 ? (
              healthNotes.map((line, i) => (
                <Text key={i} style={styles.healthWarnText}>
                  • {line}
                </Text>
              ))
            ) : (
              <Text style={styles.healthWarnText}>Chưa ghi nhận bệnh nền hay dị ứng đặc biệt.</Text>
            )}
          </View>
        </View>

        {/* Two-way Check-in area */}
        {isAssigned && !waitingCheckInConfirm && (
          <PrimaryButton
            label={busy ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu Check-in'}
            busy={busy}
            onPress={handleRequestCheckIn}
          />
        )}

        {waitingCheckInConfirm && (
          <View style={styles.waitingCard}>
            <View style={styles.waitingHeader}>
              <Ionicons name="time-outline" size={20} color="#b45309" />
              <Text style={styles.waitingTitle}>
                Đang chờ xác nhận Check-in (đã gửi lúc {formatTimeOnly(detail.checkInRequestedAt)})
              </Text>
            </View>
            <Text style={styles.waitingDesc}>
              Người cao tuổi hoặc Người thân cần bấm "Xác nhận đã đến" trên app để bắt đầu ca làm. Nếu chưa thấy xác nhận, hãy gọi số liên hệ phía trên.
            </Text>
            <View style={styles.waitingActions}>
              <Pressable
                style={[styles.refreshStatusBtn, busy && styles.disabled]}
                disabled={busy}
                onPress={onRefresh}
              >
                <Text style={styles.refreshStatusText}>Kiểm tra xác nhận</Text>
              </Pressable>
              <Pressable
                style={[styles.resendBtn, busy && styles.disabled]}
                disabled={busy}
                onPress={handleRequestCheckIn}
              >
                <Text style={styles.resendText}>Gửi nhắc lại</Text>
              </Pressable>
            </View>
          </View>
        )}

        {isInProgress && (
          <View style={styles.checkedInBar}>
            <Ionicons name="checkmark-circle" size={20} color="#15803d" />
            <Text style={styles.checkedInText}>
              Đã xác nhận Check-in lúc {formatTimeOnly(detail.checkInTime)}
            </Text>
          </View>
        )}

        {isCompleted && (
          <View style={styles.checkedInBar}>
            <Ionicons name="checkmark-done-circle" size={20} color="#15803d" />
            <Text style={styles.checkedInText}>
              Hoàn thành · Check-in {formatTimeOnly(detail.checkInTime)} · Check-out{' '}
              {formatTimeOnly(detail.checkOutTime)}
            </Text>
          </View>
        )}

        {/* Result form */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Kết quả thực hiện</Text>
          {isAssigned && (
            <Text style={styles.lockHint}>
              Chỉ nhập được kết quả sau khi Người cao tuổi hoặc Người thân xác nhận Check-in.
            </Text>
          )}

          <Text style={styles.label}>
            Kết quả đã làm <Text style={styles.requiredMark}>*</Text>
          </Text>
          <TextInput
            style={[styles.textarea, !isInProgress && styles.inputDisabled]}
            editable={isInProgress}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            value={taskResult}
            onChangeText={setTaskResult}
            placeholder="Ghi rõ các công việc chăm sóc đã hoàn thành..."
          />

          <Text style={styles.label}>Quan sát về bệnh nhân</Text>
          <TextInput
            style={[styles.textarea, !isInProgress && styles.inputDisabled]}
            editable={isInProgress}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            value={observations}
            onChangeText={setObservations}
            placeholder="Tình trạng ăn uống, tinh thần, vận động..."
          />

          <Text style={styles.label}>Chỉ số đo thêm (tùy chọn)</Text>
          <TextInput
            style={[styles.input, !isInProgress && styles.inputDisabled]}
            editable={isInProgress}
            value={optionalMeasurements}
            onChangeText={setOptionalMeasurements}
            placeholder="Ví dụ: Uống đủ 1.5L nước, ăn hết suất"
          />

          {waitingCheckOutConfirm && (
            <View style={styles.waitingCard}>
              <View style={styles.waitingHeader}>
                <Ionicons name="time-outline" size={20} color="#b45309" />
                <Text style={styles.waitingTitle}>
                  Đang chờ xác nhận Check-out (gửi lúc {formatTimeOnly(detail.checkOutRequestedAt)})
                </Text>
              </View>
              <Text style={styles.waitingDesc}>
                Người cao tuổi hoặc Người thân đang xem kết quả để xác nhận hoàn thành công việc.
              </Text>
              <View style={styles.waitingActions}>
                <Pressable
                  style={[styles.refreshStatusBtn, busy && styles.disabled]}
                  disabled={busy}
                  onPress={onRefresh}
                >
                  <Text style={styles.refreshStatusText}>Kiểm tra xác nhận</Text>
                </Pressable>
                <Pressable
                  style={[styles.resendBtn, busy && styles.disabled]}
                  disabled={busy}
                  onPress={handleCheckOut}
                >
                  <Text style={styles.resendText}>Gửi nhắc lại</Text>
                </Pressable>
              </View>
            </View>
          )}

          {isInProgress && (
            <View style={styles.actionStack}>
              <Pressable
                style={[styles.secondaryBtn, busy && styles.disabled]}
                disabled={busy}
                onPress={handleSaveResult}
              >
                <Text style={styles.secondaryBtnText}>Lưu kết quả</Text>
              </Pressable>
              {!waitingCheckOutConfirm && (
                <PrimaryButton
                  label={busy ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu Check-out & Hoàn thành'}
                  busy={busy}
                  disabled={!taskResult.trim()}
                  onPress={handleCheckOut}
                />
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  stepper: { flexDirection: 'row', gap: 6 },
  stepItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
  },
  stepItemActive: { backgroundColor: colors.primary },
  stepText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  stepTextActive: { color: '#fff' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 8,
  },
  serviceTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  serviceChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  serviceChip: {
    backgroundColor: '#eff6ff',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  serviceChipText: { fontSize: 12, color: '#1d4ed8', fontWeight: '600' },
  patientLine: { fontSize: 15, fontWeight: '600', color: colors.primary },
  meta: { fontSize: 13, color: colors.textMuted },
  costLine: { fontSize: 14, fontWeight: '700', color: '#0f766e' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  contactHint: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  contactName: { fontSize: 14, fontWeight: '700', color: colors.text },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#15803d',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  callBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  bodyText: { fontSize: 14, color: colors.text, lineHeight: 20 },
  healthWarn: {
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    gap: 4,
    marginTop: 4,
  },
  healthWarnHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  healthWarnTitle: { fontSize: 14, fontWeight: '700', color: '#92400e' },
  healthWarnText: { fontSize: 13, color: '#78350f', lineHeight: 18 },
  waitingCard: {
    backgroundColor: '#fffbeb',
    borderColor: '#fcd34d',
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 8,
  },
  waitingHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  waitingTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: '#92400e' },
  waitingDesc: { fontSize: 13, color: '#78350f', lineHeight: 19 },
  waitingActions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  refreshStatusBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  refreshStatusText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  resendBtn: {
    borderWidth: 1,
    borderColor: '#d97706',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  resendText: { color: '#b45309', fontSize: 13, fontWeight: '700' },
  checkedInBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#dcfce7',
    borderRadius: radius.md,
    padding: 12,
  },
  checkedInText: { fontSize: 14, fontWeight: '700', color: '#166534', flex: 1 },
  lockHint: { fontSize: 13, color: colors.textMuted, fontStyle: 'italic' },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginTop: 4 },
  requiredMark: { color: '#dc2626', fontWeight: '700' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
  },
  textarea: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    fontSize: 14,
    color: colors.text,
    minHeight: 76,
  },
  inputDisabled: { backgroundColor: '#f1f5f9', color: colors.textMuted },
  actionStack: { gap: 10, marginTop: 8 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  msgBox: { borderRadius: radius.md, padding: 10 },
  msgOk: { backgroundColor: '#dcfce7' },
  msgErr: { backgroundColor: '#fee2e2' },
  msgText: { fontSize: 13, fontWeight: '600', lineHeight: 19 },
  msgTextOk: { color: '#166534' },
  msgTextErr: { color: '#991b1b' },
})
