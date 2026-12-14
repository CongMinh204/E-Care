import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, View } from 'react-native'
import { datePart, dayOfMonth, isoWeekday, monthOf, nowLocal, timePart } from './dates'
import { colors, radius } from './theme'
import { useI18n } from '../i18n/context'
import type { Appointment } from '../types/appointment'

/** One appointment: date block, doctor, room, time and status badge (mock-up ND_LichKham). */
export function AppointmentCard({ appointment }: { appointment: Appointment }) {
  const { t } = useI18n()
  const date = datePart(appointment.start)
  const completed = appointment.status === 'Completed'
  // A visit the patient did not come to is shown like a cancelled one.
  const cancelled = appointment.status === 'Cancelled' || appointment.status === 'NoShow'
  // Booked but already over: the doctor has not completed the visit yet.
  const pending = appointment.status === 'Booked' && appointment.end < nowLocal()
  // Checked in and waiting (or being examined): show the queue number instead of "Booked".
  const queued =
    appointment.status === 'Booked' && appointment.queueNumber !== null && date === nowLocal().slice(0, 10)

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
              ●{' '}
              {queued
                ? t('appointment.queueShort').replace('{n}', String(appointment.queueNumber))
                : pending
                  ? t('appointment.status.Pending')
                  : t(`appointment.status.${appointment.status}`)}
            </Text>
          </View>
        </View>
        {appointment.reason && (
          <Text style={styles.reason} numberOfLines={2}>
            {t('booking.reasonLabel')}: {appointment.reason}
          </Text>
        )}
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
  reason: { fontSize: 13, color: colors.textMuted, marginTop: 4, fontStyle: 'italic' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' },
  time: { fontSize: 15, fontWeight: '700', color: colors.text },
  badge: { backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeDone: { backgroundColor: colors.successSoft },
  badgeCancelled: { backgroundColor: colors.disabled },
  badgeText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  badgeTextDone: { color: colors.success },
  badgeTextCancelled: { color: colors.textMuted },
})
