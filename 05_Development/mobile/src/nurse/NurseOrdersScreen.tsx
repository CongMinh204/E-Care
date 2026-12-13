import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '../api/client'
import { fetchNurseCareOrders, type NurseOrderItem } from '../api/nurse/careOrders'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { colors, radius } from '../components/theme'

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

function statusMeta(order: NurseOrderItem): { label: string; bg: string; fg: string } {
  if (order.status === 'Completed') return { label: 'Hoàn tất', bg: '#dcfce7', fg: '#15803d' }
  if (order.checkInTime) return { label: 'Đang thực hiện', bg: '#fef3c7', fg: '#b45309' }
  return { label: 'Đang mở', bg: '#dbeafe', fg: '#1d4ed8' }
}

/** NS_YLenh — Nurse assigned care orders list (UC-59). */
export function NurseOrdersScreen({ navigation }: any) {
  const [tab, setTab] = useState<'Open' | 'Completed'>('Open')
  const [openOrders, setOpenOrders] = useState<NurseOrderItem[]>([])
  const [completedOrders, setCompletedOrders] = useState<NurseOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [openList, doneList] = await Promise.all([
        fetchNurseCareOrders('Open'),
        fetchNurseCareOrders('Completed'),
      ])
      setOpenOrders(openList)
      setCompletedOrders(doneList)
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

  const list = tab === 'Open' ? openOrders : completedOrders

  if (loading && openOrders.length === 0 && completedOrders.length === 0) return <LoadingView />
  if (error) return <ErrorBox code={error} onRetry={load} />

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.tabs}>
        <Pressable
          style={[styles.tabBtn, tab === 'Open' && styles.tabBtnActive]}
          onPress={() => setTab('Open')}
        >
          <Text style={[styles.tabText, tab === 'Open' && styles.tabTextActive]}>
            Đang mở ({openOrders.length})
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tabBtn, tab === 'Completed' && styles.tabBtnActive]}
          onPress={() => setTab('Completed')}
        >
          <Text style={[styles.tabText, tab === 'Completed' && styles.tabTextActive]}>
            Hoàn tất ({completedOrders.length})
          </Text>
        </Pressable>
      </View>

      <Text style={styles.note}>Y lệnh hệ thống tự phân công cho bạn.</Text>

      {list.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {tab === 'Open'
              ? 'Hiện chưa có y lệnh nào đang mở.'
              : 'Chưa có y lệnh nào đã hoàn tất.'}
          </Text>
        </View>
      ) : (
        list.map((order) => {
          const meta = statusMeta(order)
          return (
            <Pressable
              key={order.id}
              style={styles.card}
              onPress={() => navigation.navigate('NurseOrderDetail', { orderId: order.id })}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.title}>{order.orderTitle}</Text>
                <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.badgeText, { color: meta.fg }]}>{meta.label}</Text>
                </View>
              </View>

              <View style={styles.infoRow}>
                <Ionicons name="person-outline" size={16} color={colors.textMuted} />
                <Text style={styles.infoText}>
                  {order.patientName} ({order.patientCode})
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons name="time-outline" size={16} color={colors.textMuted} />
                <Text style={styles.infoText}>
                  {formatShortRange(order.scheduledStart, order.scheduledEnd)}
                </Text>
              </View>

              <View style={styles.tagRow}>
                <View style={styles.tag}>
                  <Text style={styles.tagText}>{order.orderType}</Text>
                </View>
                {order.requiresVitals && (
                  <View style={styles.tag}>
                    <Text style={styles.tagText}>Đo sinh tồn</Text>
                  </View>
                )}
                {order.requiresMedAdmin && (
                  <View style={styles.tag}>
                    <Text style={styles.tagText}>Cho uống thuốc</Text>
                  </View>
                )}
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
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.sm, alignItems: 'center' },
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
  title: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoText: { flex: 1, fontSize: 13, color: colors.textMuted },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  tag: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  tagText: { fontSize: 11, fontWeight: '600', color: colors.text },
})
