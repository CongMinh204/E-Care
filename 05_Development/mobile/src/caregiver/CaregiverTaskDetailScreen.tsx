import { Ionicons } from '@expo/vector-icons'
import { useCallback, useEffect, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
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

function formatTimeOnly(iso: string | null): string {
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

/** CG_ThucHienCongViec — Caregiver task execution (UC-32, UC-33; no cancel/decline button). */
export function CaregiverTaskDetailScreen({ route }: any) {
  const taskId: number = route.params.taskId
  const { t } = useI18n()

  const [detail, setDetail] = useState<CaregiverTaskDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [taskResult, setTaskResult] = useState('')
  const [observations, setObservations] = useState('')
  const [optionalMeasurements, setOptionalMeasurements] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const syncForm = (d: CaregiverTaskDetail) => {
    setDetail(d)
    setTaskResult(d.taskResult ?? '')
    setObservations(d.observations ?? '')
    setOptionalMeasurements(d.optionalMeasurements ?? '')
  }

  const load = useCallback(async () => {
    setError(null)
    try {
      const d = await fetchCaregiverTaskDetail(taskId)
      syncForm(d)
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'UNKNOWN')
    } finally {
      setLoading(false)
    }
  }, [taskId])

  useEffect(() => {
    void load()
  }, [load])

  const handleCheckIn = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await checkInCaregiverTask(taskId)
      syncForm(updated)
      setFeedback({ ok: true, text: 'Đã check-in thành công. Bạn có thể ghi nhận kết quả.' })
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
      syncForm(updated)
      setFeedback({ ok: true, text: 'Đã lưu kết quả thực hiện.' })
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const executeCheckOut = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      await saveCaregiverTaskResult(taskId, {
        taskResult,
        observations,
        optionalMeasurements,
      })
      const updated = await checkOutCaregiverTask(taskId)
      syncForm(updated)
      showNotice('Hoàn thành công việc', 'Bạn đã check-out và gửi thông báo cho người cao tuổi & gia đình.')
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const handleCheckOut = () => {
    if (!taskResult.trim()) {
      setFeedback({ ok: false, text: 'Vui lòng nhập kết quả đã làm trước khi check-out.' })
      return
    }
    confirmAction(
      'Xác nhận Check-out & Hoàn thành',
      'Sau khi check-out, công việc sẽ chốt hoàn thành và gửi báo cáo cho người cao tuổi & gia đình. Bạn chắc chắn muốn tiếp tục?',
      () => {
        void executeCheckOut()
      },
      'Check-out',
    )
  }

  if (loading && !detail) return <LoadingView />
  if (error || !detail) return <ErrorBox code={error ?? 'UNKNOWN'} onRetry={load} />

  const step = detail.status === 'Assigned' ? 1 : detail.status === 'In Progress' ? 2 : 3
  const isAssigned = detail.status === 'Assigned'
  const isInProgress = detail.status === 'In Progress'
  const isCompleted = detail.status === 'Completed'

  const services =
    detail.selectedServices && detail.selectedServices.length > 0
      ? detail.selectedServices
      : [detail.taskName]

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

        {/* Check-in banner / button (NO cancel/decline button per spec) */}
        {isAssigned && (
          <PrimaryButton
            label={busy ? 'Đang check-in...' : 'Check-in bắt đầu công việc'}
            busy={busy}
            onPress={handleCheckIn}
          />
        )}

        {isInProgress && (
          <View style={styles.checkedInBar}>
            <Ionicons name="checkmark-circle" size={20} color="#15803d" />
            <Text style={styles.checkedInText}>
              Đã check-in lúc {formatTimeOnly(detail.checkInTime)}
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
            <Text style={styles.lockHint}>Vui lòng Check-in trước khi nhập kết quả thực hiện.</Text>
          )}

          <Text style={styles.label}>Kết quả đã làm *</Text>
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

          {feedback && (
            <View style={[styles.msgBox, feedback.ok ? styles.msgOk : styles.msgErr]}>
              <Text style={[styles.msgText, feedback.ok ? styles.msgTextOk : styles.msgTextErr]}>
                {feedback.text}
              </Text>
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
              <PrimaryButton
                label={busy ? 'Đang xử lý...' : 'Check-out & Hoàn thành'}
                busy={busy}
                disabled={!taskResult.trim()}
                onPress={handleCheckOut}
              />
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
  msgText: { fontSize: 13, fontWeight: '600' },
  msgTextOk: { color: '#166534' },
  msgTextErr: { color: '#991b1b' },
})
