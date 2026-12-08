import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, View } from 'react-native'
import { datePart, dayOfMonth, isoWeekday, monthOf, timePart } from '../components/dates'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'
import type { Appointment } from '../types/appointment'

/** One appointment: date block, doctor, room, time and status badge (mock-up ND_LichKham). */
export function AppointmentCard({ appointment }: { appointment: Appointment }) {
  const { t } = useI18n()
  const date = datePart(appointment.start)
  const completed = appointment.status === 'Completed'
  const cancelled = appointment.status === 'Cancelled'

  return (
    <View style={styles.row}>
      <View style={styles.dateBlock}>
        <Text style={styles.month}>
          {t('month.short')} {monthOf(date)}
        </Text>
        <Text style={styles.day}>{dayOfMonth(date)}</Text>
        <Text style={styles.weekday}>{t(`weekday.long.${isoWeekday(date)}`)}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.doctor}>BS. {appointment.doctorName}</Text>
        <Text style={styles.meta}>
          {appointment.specialty} · {t('appointment.room')} {appointment.room}
        </Text>
        <View style={styles.timeRow}>
          <Ionicons name="time-outline" size={15} color={colors.text} />
          <Text style={styles.time}>
            {timePart(appointment.start)} - {timePart(appointment.end)}
          </Text>
          <View style={[styles.badge, completed && styles.badgeDone, cancelled && styles.badgeCancelled]}>
            <Text style={[styles.badgeText, completed && styles.badgeTextDone, cancelled && styles.badgeTextCancelled]}>
              ● {t(`appointment.status.${appointment.status}`)}
            </Text>
          </View>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  dateBlock: {
    width: 64,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: '#EFEAFD',
    alignItems: 'center',
  },
  month: { fontSize: 11, fontWeight: '700', color: '#6A4FD0' },
  day: { fontSize: 22, fontWeight: '800', color: '#6A4FD0' },
  weekday: { fontSize: 10, color: '#6A4FD0' },
  info: { flex: 1, gap: 2 },
  doctor: { fontSize: 15, fontWeight: '700', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' },
  time: { fontSize: 15, fontWeight: '700', color: colors.text },
  badge: { backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeDone: { backgroundColor: colors.successSoft },
  badgeCancelled: { backgroundColor: colors.disabled },
  badgeText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  badgeTextDone: { color: colors.success },
  badgeTextCancelled: { color: colors.textMuted },
})
