import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { useCallback, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import {
  cancelCareTask,
  fetchCareTasks,
  submitCareTaskFeedback,
  type CareTaskFeedbackType,
  type CareTaskItem,
} from '../api/common/careTasks'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/auth-context'
import { confirmAction, showNotice } from '../components/dialogs'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { PatientSwitcher } from '../components/PatientSwitcher'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { useBookablePatients } from '../components/useBookablePatients'
import { errorKey } from '../i18n/errors'

const STATUS_META: Record<
  CareTaskItem['status'],
  { label: string; bg: string; fg: string }
> = {
  Requested: { label: 'Đã yêu cầu', bg: '#f1f5f9', fg: '#475569' },
  Assigned: { label: 'Đã phân công', bg: '#dbeafe', fg: '#1d4ed8' },
  'In Progress': { label: 'Đang thực hiện', bg: '#fef3c7', fg: '#b45309' },
  Completed: { label: 'Hoàn thành', bg: '#dcfce7', fg: '#15803d' },
  Cancelled: { label: 'Đã hủy', bg: '#f1f5f9', fg: '#64748b' },
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`
}

function formatRange(startIso: string, endIso: string): string {
  const s = new Date(startIso)
  const e = new Date(endIso)
  return `${pad2(s.getDate())}/${pad2(s.getMonth() + 1)}/${s.getFullYear()}, ${pad2(s.getHours())}:${pad2(
    s.getMinutes(),
  )} - ${pad2(e.getHours())}:${pad2(e.getMinutes())}`
}

function formatTimeOnly(iso: string | null): string {
  if (!iso) return '--:--'
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function formatHours(hours?: number): string {
  if (!hours || hours <= 0) return ''
  return Number.isInteger(hours) ? `${hours} giờ` : `${hours.toFixed(1).replace(/\.0$/, '')} giờ`
}

const FEEDBACK_OPTIONS: Array<{
  type: CareTaskFeedbackType
  label: string
  tone: 'danger' | 'warn' | 'ok' | 'neutral'
}> = [
  { type: 'NOT_ARRIVED', label: 'Người chăm sóc chưa đến', tone: 'danger' },
  { type: 'LATE', label: 'Đến muộn', tone: 'warn' },
  { type: 'QUALITY_ISSUE', label: 'Chưa hài lòng', tone: 'warn' },
  { type: 'SATISFIED', label: 'Hài lòng', tone: 'ok' },
  { type: 'OTHER', label: 'Khác', tone: 'neutral' },
]

function feedbackLabel(type?: string | null): string {
  switch (type) {
    case 'NOT_ARRIVED':
      return 'Người chăm sóc chưa đến'
    case 'LATE':
      return 'Đến muộn'
    case 'QUALITY_ISSUE':
      return 'Chưa hài lòng'
    case 'SATISFIED':
      return 'Hài lòng'
    case 'OTHER':
      return 'Phản hồi khác'
    default:
      return type ?? ''
  }
}

/** ND_TrangThaiDichVu (Elderly) & NN_DichVu (Family Member) — UC-29, UC-34. */
export function CareServicesScreen({ navigation }: any) {
  const { user } = useAuth()
  const isFamily = user?.role === 'FAMILY_MEMBER'

  const patientState = useBookablePatients()
  const [tab, setTab] = useState<'active' | 'history'>('active')
  const [tasks, setTasks] = useState<CareTaskItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const [feedbackTaskId, setFeedbackTaskId] = useState<number | null>(null)
  const [feedbackType, setFeedbackType] = useState<CareTaskFeedbackType>('NOT_ARRIVED')
  const [feedbackMessage, setFeedbackMessage] = useState('')
  const [submittingFeedback, setSubmittingFeedback] = useState(false)

  const selectedPatientId = isFamily ? patientState.selected?.patientId : undefined

  const loadTasks = useCallback(async () => {
    if (isFamily && !selectedPatientId) {
      setTasks([])
      setLoading(false)
      setRefreshing(false)
      return
    }
    setError(null)
    try {
      const list = await fetchCareTasks(selectedPatientId)
      setTasks(list)
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'UNKNOWN')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [isFamily, selectedPatientId])

  const onRefresh = () => {
    setRefreshing(true)
    void loadTasks()
  }

  useFocusEffect(
    useCallback(() => {
      void loadTasks()
    }, [loadTasks]),
  )

  const activeTasks = useMemo(
    () => tasks.filter((item) => item.status !== 'Completed' && item.status !== 'Cancelled'),
    [tasks],
  )
  const historyTasks = useMemo(
    () => tasks.filter((item) => item.status === 'Completed' || item.status === 'Cancelled'),
    [tasks],
  )
  const shownTasks = tab === 'active' ? activeTasks : historyTasks

  const confirmCancel = (task: CareTaskItem) => {
    confirmAction(
      'Hủy yêu cầu dịch vụ',
      `Bạn có chắc muốn hủy yêu cầu "${task.taskName}" (${formatRange(
        task.preferredStart,
        task.preferredEnd,
      )})?`,
      () => {
        void (async () => {
          setCancellingId(task.id)
          try {
            await cancelCareTask(task.id)
            await loadTasks()
          } catch (e) {
            showNotice('Không thể hủy', e instanceof ApiError ? errorKey(e.code) : 'Có lỗi xảy ra, vui lòng thử lại')
          } finally {
            setCancellingId(null)
          }
        })()
      },
      'Hủy yêu cầu',
    )
  }

  const openFeedbackForm = (task: CareTaskItem) => {
    if (feedbackTaskId === task.id) {
      setFeedbackTaskId(null)
      return
    }
    const defaultType: CareTaskFeedbackType =
      (task.customerFeedbackType as CareTaskFeedbackType) ||
      (task.status === 'Completed' ? 'SATISFIED' : 'NOT_ARRIVED')
    setFeedbackTaskId(task.id)
    setFeedbackType(defaultType)
    setFeedbackMessage(task.customerFeedbackMessage ?? '')
  }

  const handleSubmitFeedback = async (task: CareTaskItem) => {
    if (feedbackType === 'OTHER' && !feedbackMessage.trim()) {
      showNotice('Thiếu nội dung', 'Vui lòng nhập nội dung phản hồi.')
      return
    }
    setSubmittingFeedback(true)
    try {
      await submitCareTaskFeedback(task.id, {
        feedbackType,
        message: feedbackMessage.trim() || undefined,
      })
      setFeedbackTaskId(null)
      setFeedbackMessage('')
      showNotice(
        'Đã gửi phản hồi',
        feedbackType === 'SATISFIED'
          ? 'Cảm ơn bạn đã chia sẻ đánh giá về dịch vụ.'
          : 'Phản hồi của bạn đã được chuyển ngay đến bộ phận điều phối (Staff) để hỗ trợ xử lý.',
      )
      await loadTasks()
    } catch (e) {
      showNotice(
        'Không thể gửi phản hồi',
        e instanceof ApiError ? e.message || errorKey(e.code) : 'Có lỗi xảy ra, vui lòng thử lại',
      )
    } finally {
      setSubmittingFeedback(false)
    }
  }

  const handleReorder = (task: CareTaskItem) => {
    const serviceIds =
      task.selectedServiceIds && task.selectedServiceIds.length > 0
        ? task.selectedServiceIds
        : [task.caregiverTaskTypeId]
    navigation.navigate('RequestCareTask', {
      patientId: selectedPatientId,
      serviceIds,
    })
  }

  if (isFamily && patientState.loading) return <LoadingView />
  if (isFamily && patientState.error) {
    return <ErrorBox code={patientState.error} onRetry={patientState.reload} />
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {isFamily && patientState.selected && (
        <PatientSwitcher
          patients={patientState.patients}
          selected={patientState.selected}
          onSelect={patientState.select}
        />
      )}

      {isFamily && !patientState.selected ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            Chưa có người cao tuổi nào được liên kết. Hãy liên kết trước khi đặt dịch vụ.
          </Text>
          <PrimaryButton
            label="Liên kết người cao tuổi"
            onPress={() => navigation.navigate('FamilyLinks')}
          />
        </View>
      ) : (
        <>
          <PrimaryButton
            label="+ Đặt dịch vụ mới"
            onPress={() =>
              navigation.navigate('RequestCareTask', { patientId: selectedPatientId })
            }
          />

          {/* 2 Tabs: Active / History */}
          <View style={styles.tabs}>
            <Pressable
              style={[styles.tabBtn, tab === 'active' && styles.tabBtnActive]}
              onPress={() => setTab('active')}
            >
              <Text style={[styles.tabText, tab === 'active' && styles.tabTextActive]}>
                Đang xử lý ({activeTasks.length})
              </Text>
            </Pressable>
            <Pressable
              style={[styles.tabBtn, tab === 'history' && styles.tabBtnActive]}
              onPress={() => setTab('history')}
            >
              <Text style={[styles.tabText, tab === 'history' && styles.tabTextActive]}>
                Lịch sử ({historyTasks.length})
              </Text>
            </Pressable>
          </View>

          {loading ? (
            <LoadingView />
          ) : error ? (
            <ErrorBox code={error} onRetry={loadTasks} />
          ) : shownTasks.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                {tab === 'active'
                  ? 'Hiện chưa có dịch vụ chăm sóc nào đang xử lý.'
                  : 'Chưa có lịch sử dịch vụ nào.'}
              </Text>
            </View>
          ) : (
            shownTasks.map((task) => {
              const meta = STATUS_META[task.status] ?? STATUS_META.Requested
              const isExpanded = expandedId === task.id
              const services =
                task.selectedServices && task.selectedServices.length > 0
                  ? task.selectedServices
                  : [task.taskName]

              return (
                <View key={task.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.taskName}>{task.taskName}</Text>
                    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.badgeText, { color: meta.fg }]}>{meta.label}</Text>
                    </View>
                  </View>

                  {services.length > 1 && (
                    <View style={styles.serviceChips}>
                      {services.map((name, idx) => (
                        <View key={`${task.id}-svc-${idx}`} style={styles.serviceChip}>
                          <Text style={styles.serviceChipText}>{name}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <Text style={styles.meta}>
                    {formatRange(task.preferredStart, task.preferredEnd)}
                    {task.durationHours ? ` · ${formatHours(task.durationHours)}` : ''}
                  </Text>

                  {task.estimatedCost != null && task.estimatedCost > 0 && (
                    <Text style={styles.costLine}>
                      Tạm tính: {formatVnd(task.estimatedCost)}
                      {task.hourlyRateTotal ? ` (${formatVnd(task.hourlyRateTotal)}/giờ)` : ''}
                    </Text>
                  )}

                  {!!task.requestNote && (
                    <Text style={styles.noteLine}>
                      <Text style={styles.bold}>Ghi chú của bạn: </Text>
                      {task.requestNote}
                    </Text>
                  )}

                  {task.status === 'Assigned' && (
                    <View style={styles.statusBody}>
                      <Text style={styles.infoText}>
                        Người chăm sóc: {task.assignedCaregiverName ?? 'Đã phân công'}
                      </Text>

                      {task.lateNotifiedAt && (
                        <View style={styles.lateNoticeBanner}>
                          <Ionicons name="time-outline" size={18} color="#b45309" />
                          <Text style={styles.lateNoticeText}>
                            Trung tâm đã báo người chăm sóc đến muộn (lúc {formatTimeOnly(task.lateNotifiedAt)}). Nếu không thể chờ, bạn có thể bấm Hủy yêu cầu bên dưới.
                          </Text>
                        </View>
                      )}

                      <View style={styles.inlineActionRow}>
                        <Pressable
                          style={[styles.cancelBtn, cancellingId === task.id && styles.disabled]}
                          disabled={cancellingId === task.id}
                          onPress={() => confirmCancel(task)}
                        >
                          <Text style={styles.cancelBtnText}>
                            {cancellingId === task.id ? 'Đang hủy...' : 'Hủy yêu cầu'}
                          </Text>
                        </Pressable>

                        <Pressable
                          style={styles.feedbackTriggerBtn}
                          onPress={() => openFeedbackForm(task)}
                        >
                          <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.textMuted} />
                          <Text style={styles.feedbackTriggerText}>
                            {task.customerFeedbackType ? 'Sửa phản hồi' : 'Phản hồi'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {task.status === 'In Progress' && (
                    <View style={styles.statusBody}>
                      <View style={styles.inProgressBanner}>
                        <Text style={styles.inProgressText}>
                          {task.assignedCaregiverName ?? 'Người chăm sóc'} đã check-in lúc{' '}
                          {formatTimeOnly(task.checkInTime)}
                        </Text>
                      </View>

                      <Pressable
                        style={styles.feedbackTriggerBtn}
                        onPress={() => openFeedbackForm(task)}
                      >
                        <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.textMuted} />
                        <Text style={styles.feedbackTriggerText}>
                          {task.customerFeedbackType ? 'Sửa phản hồi' : 'Gửi phản hồi (nếu có sự cố)'}
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {task.status === 'Completed' && (
                    <View style={styles.resultBox}>
                      {task.assignedCaregiverName && (
                        <Text style={styles.resultLine}>
                          <Text style={styles.bold}>Người chăm sóc: </Text>
                          {task.assignedCaregiverName}
                        </Text>
                      )}
                      {task.taskResult && (
                        <Text style={styles.resultLine}>
                          <Text style={styles.bold}>Kết quả: </Text>
                          {task.taskResult}
                        </Text>
                      )}
                      {task.observations && (
                        <Text style={styles.resultLine}>
                          <Text style={styles.bold}>Quan sát: </Text>
                          {task.observations}
                        </Text>
                      )}
                      {isExpanded && (
                        <View style={styles.extraBox}>
                          <Text style={styles.meta}>
                            Check-in: {formatTimeOnly(task.checkInTime)} · Check-out:{' '}
                            {formatTimeOnly(task.checkOutTime)}
                          </Text>
                          {task.optionalMeasurements && (
                            <Text style={styles.resultLine}>
                              <Text style={styles.bold}>Chỉ số đo thêm: </Text>
                              {task.optionalMeasurements}
                            </Text>
                          )}
                        </View>
                      )}
                      <View style={styles.footerActions}>
                        <Pressable
                          style={styles.toggleBtn}
                          onPress={() => setExpandedId(isExpanded ? null : task.id)}
                        >
                          <Text style={styles.toggleBtnText}>
                            {isExpanded ? 'Thu gọn' : 'Xem chi tiết'}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={styles.feedbackTriggerBtn}
                          onPress={() => openFeedbackForm(task)}
                        >
                          <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.textMuted} />
                          <Text style={styles.feedbackTriggerText}>
                            {task.customerFeedbackType ? 'Sửa phản hồi' : 'Phản hồi'}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={styles.reorderBtn}
                          onPress={() => handleReorder(task)}
                        >
                          <Text style={styles.reorderBtnText}>Đặt lại</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {/* Existing customer feedback summary (if submitted) */}
                  {task.customerFeedbackType && feedbackTaskId !== task.id && (
                    <View
                      style={[
                        styles.feedbackSummaryBox,
                        task.customerFeedbackType === 'SATISFIED'
                          ? styles.feedbackSummaryOk
                          : styles.feedbackSummaryWarn,
                      ]}
                    >
                      <Text
                        style={[
                          styles.feedbackSummaryTitle,
                          task.customerFeedbackType === 'SATISFIED'
                            ? styles.feedbackSummaryTitleOk
                            : styles.feedbackSummaryTitleWarn,
                        ]}
                      >
                        Phản hồi của bạn: {feedbackLabel(task.customerFeedbackType)}
                        {task.customerFeedbackAt ? ` (${formatTimeOnly(task.customerFeedbackAt)})` : ''}
                      </Text>
                      {!!task.customerFeedbackMessage && (
                        <Text style={styles.feedbackSummaryMsg}>{task.customerFeedbackMessage}</Text>
                      )}
                    </View>
                  )}

                  {/* Optional 1-tap feedback form */}
                  {feedbackTaskId === task.id && (
                    <View style={styles.feedbackFormBox}>
                      <Text style={styles.feedbackFormTitle}>Gửi phản hồi cho trung tâm (không bắt buộc)</Text>
                      <View style={styles.feedbackChips}>
                        {FEEDBACK_OPTIONS.map((opt) => {
                          const active = feedbackType === opt.type
                          return (
                            <Pressable
                              key={opt.type}
                              style={[
                                styles.feedbackChip,
                                active && styles.feedbackChipActive,
                                active && opt.tone === 'danger' && styles.feedbackChipDanger,
                                active && opt.tone === 'ok' && styles.feedbackChipOk,
                              ]}
                              onPress={() => setFeedbackType(opt.type)}
                            >
                              <Text
                                style={[
                                  styles.feedbackChipText,
                                  active && styles.feedbackChipTextActive,
                                ]}
                              >
                                {opt.label}
                              </Text>
                            </Pressable>
                          )
                        })}
                      </View>
                      <TextInput
                        style={styles.feedbackInput}
                        value={feedbackMessage}
                        onChangeText={setFeedbackMessage}
                        multiline
                        numberOfLines={2}
                        textAlignVertical="top"
                        placeholder={
                          feedbackType === 'OTHER'
                            ? 'Nhập nội dung bạn muốn phản hồi...'
                            : 'Ghi chú thêm (không bắt buộc)...'
                        }
                      />
                      <View style={styles.feedbackActions}>
                        <Pressable
                          style={styles.feedbackCancelBtn}
                          disabled={submittingFeedback}
                          onPress={() => setFeedbackTaskId(null)}
                        >
                          <Text style={styles.feedbackCancelText}>Đóng</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.feedbackSubmitBtn, submittingFeedback && styles.disabled]}
                          disabled={submittingFeedback}
                          onPress={() => void handleSubmitFeedback(task)}
                        >
                          <Text style={styles.feedbackSubmitText}>
                            {submittingFeedback ? 'Đang gửi...' : 'Gửi phản hồi'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {task.status === 'Cancelled' && (
                    <View style={styles.footerActions}>
                      <Text style={styles.cancelledText}>Yêu cầu đã được hủy.</Text>
                      <Pressable
                        style={styles.reorderBtn}
                        onPress={() => handleReorder(task)}
                      >
                        <Text style={styles.reorderBtnText}>Đặt lại</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              )
            })
          )}
        </>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#fff' },
  tabText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { color: colors.primary, fontWeight: '700' },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 12,
  },
  emptyText: { fontSize: 15, color: colors.textMuted, textAlign: 'center' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 8,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  taskName: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 13, fontWeight: '700' },
  serviceChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  serviceChip: {
    backgroundColor: '#eff6ff',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  serviceChipText: { fontSize: 13, color: '#1d4ed8', fontWeight: '600' },
  meta: { fontSize: 14, color: colors.textMuted },
  costLine: { fontSize: 14, fontWeight: '700', color: '#0f766e' },
  noteLine: { fontSize: 14, color: colors.text, lineHeight: 20 },
  statusBody: { gap: 8, marginTop: 2 },
  infoText: { fontSize: 14, color: colors.text, fontWeight: '500' },
  cancelBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  cancelBtnText: { color: colors.danger, fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  inProgressBanner: {
    backgroundColor: '#fef3c7',
    borderRadius: radius.md,
    padding: 10,
  },
  inProgressText: { color: '#92400e', fontSize: 14, fontWeight: '600' },
  lateNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: radius.md,
    padding: 10,
  },
  lateNoticeText: {
    flex: 1,
    color: '#92400e',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  inlineActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  feedbackTriggerBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#f8fafc',
  },
  feedbackTriggerText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  feedbackSummaryBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  feedbackSummaryOk: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  feedbackSummaryWarn: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
  feedbackSummaryTitle: { fontSize: 14, fontWeight: '700' },
  feedbackSummaryTitleOk: { color: '#166534' },
  feedbackSummaryTitleWarn: { color: '#991b1b' },
  feedbackSummaryMsg: { fontSize: 14, color: colors.text, lineHeight: 20 },
  feedbackFormBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    gap: 10,
  },
  feedbackFormTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  feedbackChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  feedbackChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  feedbackChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  feedbackChipDanger: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  feedbackChipOk: { backgroundColor: '#15803d', borderColor: '#15803d' },
  feedbackChipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  feedbackChipTextActive: { color: '#fff' },
  feedbackInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    minHeight: 60,
  },
  feedbackActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  feedbackCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  feedbackCancelText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  feedbackSubmitBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  feedbackSubmitText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  resultBox: {
    backgroundColor: '#f8fafc',
    borderRadius: radius.md,
    padding: 12,
    gap: 6,
  },
  resultLine: { fontSize: 14, color: colors.text, lineHeight: 20 },
  bold: { fontWeight: '700' },
  extraBox: { marginTop: 4, gap: 4, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  toggleBtn: { paddingVertical: 4 },
  toggleBtnText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  reorderBtn: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  reorderBtnText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  cancelledText: { fontSize: 14, color: colors.textMuted, fontStyle: 'italic' },
})
