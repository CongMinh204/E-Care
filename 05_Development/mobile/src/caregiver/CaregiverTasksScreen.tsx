import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { fetchCaregiverTasks } from '../api/caregiver/tasks'
import { ApiError } from '../api/client'
import type { CareTaskItem } from '../api/common/careTasks'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { colors, radius } from '../components/theme'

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

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function formatShortRange(startIso: string, endIso: string): string {
  const s = new Date(startIso)
  const e = new Date(endIso)
  return `${pad2(s.getDate())}/${pad2(s.getMonth() + 1)}, ${pad2(s.getHours())}:${pad2(
    s.getMinutes(),
  )} - ${pad2(e.getHours())}:${pad2(e.getMinutes())}`
}

/** CG_CongViec — Caregiver assigned tasks list (UC-31). */
export function CaregiverTasksScreen({ navigation }: any) {
  const [tab, setTab] = useState<'active' | 'completed'>('active')
  const [activeTasks, setActiveTasks] = useState<CareTaskItem[]>([])
  const [completedTasks, setCompletedTasks] = useState<CareTaskItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [active, completed] = await Promise.all([
        fetchCaregiverTasks('active'),
        fetchCaregiverTasks('completed'),
      ])
      setActiveTasks(active)
      setCompletedTasks(completed)
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'UNKNOWN')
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

  const list = tab === 'active' ? activeTasks : completedTasks

  if (loading && activeTasks.length === 0 && completedTasks.length === 0) return <LoadingView />
  if (error) return <ErrorBox code={error} onRetry={load} />

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Tabs */}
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
          style={[styles.tabBtn, tab === 'completed' && styles.tabBtnActive]}
          onPress={() => setTab('completed')}
        >
          <Text style={[styles.tabText, tab === 'completed' && styles.tabTextActive]}>
            Hoàn thành ({completedTasks.length})
          </Text>
        </Pressable>
      </View>

      <Text style={styles.note}>Công việc hệ thống tự phân công cho bạn.</Text>

      {list.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {tab === 'active'
              ? 'Hiện chưa có công việc nào đang chờ thực hiện.'
              : 'Chưa có công việc nào đã hoàn thành.'}
          </Text>
        </View>
      ) : (
        list.map((task) => {
          const meta =
            task.status === 'Assigned' && task.checkInRequestedAt
              ? { label: 'Chờ xác nhận Check-in', bg: '#fef3c7', fg: '#b45309' }
              : task.status === 'In Progress' && task.checkOutRequestedAt
                ? { label: 'Chờ xác nhận Check-out', bg: '#ede9fe', fg: '#6d28d9' }
                : STATUS_META[task.status] ?? STATUS_META.Assigned
          return (
            <Pressable
              key={task.id}
              style={styles.card}
              onPress={() => navigation.navigate('CaregiverTaskDetail', { taskId: task.id })}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.taskName}>{task.taskName}</Text>
                <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.badgeText, { color: meta.fg }]}>{meta.label}</Text>
                </View>
              </View>

              <View style={styles.infoRow}>
                <Ionicons name="person-outline" size={16} color={colors.textMuted} />
                <Text style={styles.infoText}>
                  {task.patientName} ({task.patientCode})
                </Text>
              </View>

              {task.patientAddress && (
                <View style={styles.infoRow}>
                  <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                  <Text style={styles.infoText}>{task.patientAddress}</Text>
                </View>
              )}

              <View style={styles.infoRow}>
                <Ionicons name="time-outline" size={16} color={colors.textMuted} />
                <Text style={styles.infoText}>
                  {formatShortRange(task.preferredStart, task.preferredEnd)}
                </Text>
              </View>
            </Pressable>
          )
        })
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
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
  note: { fontSize: 13, color: colors.textMuted },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
  },
  emptyText: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 6,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  taskName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoText: { flex: 1, fontSize: 13, color: colors.textMuted },
})
