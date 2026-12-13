import { useFocusEffect } from '@react-navigation/native'
import { useCallback, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import {
  cancelCareTask,
  confirmCareTaskCheckIn,
  confirmCareTaskCheckOut,
  fetchCareTasks,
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
import { errorKey, useI18n } from '../i18n/context'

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

/** ND_TrangThaiDichVu (Elderly) & NN_DichVu (Family Member) — UC-29, UC-34. */
export function CareServicesScreen({ navigation }: any) {
  const { user } = useAuth()
  const { t } = useI18n()
  const isFamily = user?.role === 'FAMILY_MEMBER'

  const patientState = useBookablePatients()
  const [tab, setTab] = useState<'active' | 'history'>('active')
  const [tasks, setTasks] = useState<CareTaskItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<number | null>(null)
  const [confirmingId, setConfirmingId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)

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
            showNotice('Không thể hủy', e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN'))
          } finally {
            setCancellingId(null)
          }
        })()
      },
      'Hủy yêu cầu',
    )
  }

  const handleConfirmCheckIn = (task: CareTaskItem) => {
    confirmAction(
      'Xác nhận người chăm sóc đã đến',
      `Xác nhận ${task.assignedCaregiverName ?? 'người chăm sóc'} đã đến nhà và bắt đầu dịch vụ "${task.taskName}"?`,
      () => {
        void (async () => {
          setConfirmingId(task.id)
          try {
            await confirmCareTaskCheckIn(task.id)
            showNotice('Đã xác nhận Check-in', 'Ca chăm sóc đã chính thức bắt đầu.')
            await loadTasks()
          } catch (e) {
            showNotice('Không thể xác nhận', e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN'))
          } finally {
            setConfirmingId(null)
          }
        })()
      },
      'Xác nhận đã đến',
    )
  }

  const handleConfirmCheckOut = (task: CareTaskItem) => {
    confirmAction(
      'Xác nhận hoàn thành dịch vụ',
      `Xác nhận ${task.assignedCaregiverName ?? 'người chăm sóc'} đã hoàn thành dịch vụ "${task.taskName}"?`,
      () => {
        void (async () => {
          setConfirmingId(task.id)
          try {
            await confirmCareTaskCheckOut(task.id)
            showNotice('Đã xác nhận hoàn thành', 'Cảm ơn bạn đã xác nhận Check-out dịch vụ chăm sóc.')
            await loadTasks()
          } catch (e) {
            showNotice('Không thể xác nhận', e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN'))
          } finally {
            setConfirmingId(null)
          }
        })()
      },
      'Xác nhận hoàn thành',
    )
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

                      {task.checkInRequestedAt && (
                        <View style={styles.confirmBox}>
                          <Text style={styles.confirmTitle}>
                            Người chăm sóc đã đến (lúc {formatTimeOnly(task.checkInRequestedAt)})
                          </Text>
                          <Text style={styles.confirmDesc}>
                            Vui lòng xác nhận nếu người chăm sóc đã có mặt tại nhà để bắt đầu tính giờ.
                          </Text>
                          <Pressable
                            style={[
                              styles.confirmBtn,
                              confirmingId === task.id && styles.disabled,
                            ]}
                            disabled={confirmingId === task.id}
                            onPress={() => handleConfirmCheckIn(task)}
                          >
                            <Text style={styles.confirmBtnText}>
                              {confirmingId === task.id ? 'Đang xác nhận...' : 'Xác nhận đã đến (Check-in)'}
                            </Text>
                          </Pressable>
                        </View>
                      )}

                      <Pressable
                        style={[styles.cancelBtn, cancellingId === task.id && styles.disabled]}
                        disabled={cancellingId === task.id}
                        onPress={() => confirmCancel(task)}
                      >
                        <Text style={styles.cancelBtnText}>
                          {cancellingId === task.id ? 'Đang hủy...' : 'Hủy yêu cầu'}
                        </Text>
                      </Pressable>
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

                      {task.checkOutRequestedAt && (
                        <View style={styles.confirmBoxGreen}>
                          <Text style={styles.confirmTitleGreen}>
                            Chờ xác nhận hoàn thành (lúc {formatTimeOnly(task.checkOutRequestedAt)})
                          </Text>
                          {!!task.taskResult && (
                            <Text style={styles.resultLine}>
                              <Text style={styles.bold}>Kết quả báo cáo: </Text>
                              {task.taskResult}
                            </Text>
                          )}
                          {!!task.observations && (
                            <Text style={styles.resultLine}>
                              <Text style={styles.bold}>Quan sát: </Text>
                              {task.observations}
                            </Text>
                          )}
                          <Pressable
                            style={[
                              styles.confirmBtnGreen,
                              confirmingId === task.id && styles.disabled,
                            ]}
                            disabled={confirmingId === task.id}
                            onPress={() => handleConfirmCheckOut(task)}
                          >
                            <Text style={styles.confirmBtnText}>
                              {confirmingId === task.id
                                ? 'Đang xác nhận...'
                                : 'Xác nhận hoàn thành (Check-out)'}
                            </Text>
                          </Pressable>
                        </View>
                      )}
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
                            {isExpanded ? 'Thu gọn chi tiết' : 'Xem chi tiết'}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={styles.reorderBtn}
                          onPress={() => handleReorder(task)}
                        >
                          <Text style={styles.reorderBtnText}>Đặt lại dịch vụ này</Text>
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
  confirmBox: {
    backgroundColor: '#eff6ff',
    borderColor: '#93c5fd',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    gap: 8,
  },
  confirmTitle: { fontSize: 14, fontWeight: '700', color: '#1e3a8a' },
  confirmDesc: { fontSize: 13, color: '#1e40af', lineHeight: 19 },
  confirmBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  confirmBoxGreen: {
    backgroundColor: '#f0fdf4',
    borderColor: '#86efac',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    gap: 8,
  },
  confirmTitleGreen: { fontSize: 14, fontWeight: '700', color: '#14532d' },
  confirmBtnGreen: {
    backgroundColor: '#15803d',
    borderRadius: radius.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  confirmBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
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
  reorderBtnText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  cancelledText: { fontSize: 14, color: colors.textMuted, fontStyle: 'italic' },
})
