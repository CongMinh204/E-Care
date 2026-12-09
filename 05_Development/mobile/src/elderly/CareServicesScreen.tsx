import { useFocusEffect } from '@react-navigation/native'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { cancelCareTask, fetchCareTasks, type CareTaskItem } from '../api/common/careTasks'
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

/** ND_TrangThaiDichVu (Elderly) & NN_DichVu (Family Member) — UC-29, UC-34. */
export function CareServicesScreen({ navigation }: any) {
  const { user } = useAuth()
  const { t } = useI18n()
  const isFamily = user?.role === 'FAMILY_MEMBER'

  const patientState = useBookablePatients()
  const [tasks, setTasks] = useState<CareTaskItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const selectedPatientId = isFamily ? patientState.selected?.patientId : undefined

  const loadTasks = useCallback(async () => {
    if (isFamily && !selectedPatientId) {
      setTasks([])
      setLoading(false)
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

          {loading ? (
            <LoadingView />
          ) : error ? (
            <ErrorBox code={error} onRetry={loadTasks} />
          ) : tasks.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>Chưa có yêu cầu dịch vụ chăm sóc nào.</Text>
            </View>
          ) : (
            tasks.map((task) => {
              const meta = STATUS_META[task.status] ?? STATUS_META.Requested
              const isExpanded = expandedId === task.id
              return (
                <View key={task.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.taskName}>{task.taskName}</Text>
                    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.badgeText, { color: meta.fg }]}>{meta.label}</Text>
                    </View>
                  </View>

                  <Text style={styles.meta}>{formatRange(task.preferredStart, task.preferredEnd)}</Text>

                  {task.status === 'Assigned' && (
                    <View style={styles.statusBody}>
                      <Text style={styles.infoText}>
                        Người chăm sóc: {task.assignedCaregiverName ?? 'Đã phân công'}
                      </Text>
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
                    <View style={styles.inProgressBanner}>
                      <Text style={styles.inProgressText}>
                        {task.assignedCaregiverName ?? 'Người chăm sóc'} đã check-in lúc{' '}
                        {formatTimeOnly(task.checkInTime)}
                      </Text>
                    </View>
                  )}

                  {task.status === 'Completed' && (
                    <View style={styles.resultBox}>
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
                      <Pressable
                        style={styles.toggleBtn}
                        onPress={() => setExpandedId(isExpanded ? null : task.id)}
                      >
                        <Text style={styles.toggleBtnText}>
                          {isExpanded ? 'Thu gọn chi tiết' : 'Xem chi tiết'}
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {task.status === 'Cancelled' && (
                    <Text style={styles.cancelledText}>Yêu cầu đã được hủy.</Text>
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
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 12,
  },
  emptyText: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 8,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  taskName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  meta: { fontSize: 13, color: colors.textMuted },
  statusBody: { gap: 8, marginTop: 2 },
  infoText: { fontSize: 14, color: colors.text, fontWeight: '500' },
  cancelBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  cancelBtnText: { color: colors.danger, fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  inProgressBanner: {
    backgroundColor: '#fef3c7',
    borderRadius: radius.md,
    padding: 10,
  },
  inProgressText: { color: '#92400e', fontSize: 13, fontWeight: '600' },
  resultBox: {
    backgroundColor: '#f8fafc',
    borderRadius: radius.md,
    padding: 10,
    gap: 4,
  },
  resultLine: { fontSize: 13, color: colors.text, lineHeight: 18 },
  bold: { fontWeight: '700' },
  extraBox: { marginTop: 4, gap: 4, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 },
  toggleBtn: { alignSelf: 'flex-start', marginTop: 4 },
  toggleBtnText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  cancelledText: { fontSize: 13, color: colors.textMuted, fontStyle: 'italic' },
})
