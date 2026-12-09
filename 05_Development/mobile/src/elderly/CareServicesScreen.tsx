import { useFocusEffect } from '@react-navigation/native'
import { useCallback, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { fetchCareTasks, type CareTaskItem } from '../api/common/careTasks'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/auth-context'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { PatientSwitcher } from '../components/PatientSwitcher'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { useBookablePatients } from '../components/useBookablePatients'
import { useI18n } from '../i18n/context'

const STATUS_LABELS: Record<CareTaskItem['status'], string> = {
  Requested: 'Đã yêu cầu',
  Assigned: 'Đã phân công',
  'In Progress': 'Đang thực hiện',
  Completed: 'Hoàn thành',
  Cancelled: 'Đã hủy',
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

/** Services tab entry for Elderly & Family: book new care task and view booked list. */
export function CareServicesScreen({ navigation }: any) {
  const { user } = useAuth()
  const { t } = useI18n()
  const isFamily = user?.role === 'FAMILY_MEMBER'

  const patientState = useBookablePatients()
  const [tasks, setTasks] = useState<CareTaskItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
    }
  }, [isFamily, selectedPatientId, t])

  useFocusEffect(
    useCallback(() => {
      void loadTasks()
    }, [loadTasks]),
  )

  if (isFamily && patientState.loading) return <LoadingView />
  if (isFamily && patientState.error) {
    return <ErrorBox code={patientState.error} onRetry={patientState.reload} />
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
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
            tasks.map((task) => (
              <View key={task.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.taskName}>{task.taskName}</Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{STATUS_LABELS[task.status] ?? task.status}</Text>
                  </View>
                </View>
                <Text style={styles.meta}>{formatRange(task.preferredStart, task.preferredEnd)}</Text>
                {task.assignedCaregiverName && (
                  <Text style={styles.meta}>Người chăm sóc: {task.assignedCaregiverName}</Text>
                )}
              </View>
            ))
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
    gap: 6,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  taskName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  badge: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  meta: { fontSize: 13, color: colors.textMuted },
})
