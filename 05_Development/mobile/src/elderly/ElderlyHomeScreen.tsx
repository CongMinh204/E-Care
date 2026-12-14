import { useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { Alert, AppState, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { fetchAppointments } from '../api/common/appointments';
import { NotificationBell } from '../components/NotificationBell';
import type { Appointment } from '../types/appointment';
import { Card } from '../components/Card';
import { datePart, dayMonth, isoWeekday, timePart } from '../components/dates';
import { useBookablePatients } from '../components/useBookablePatients';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchDashboard } from '../api/common/watch';
import { useAuth } from '../auth/auth-context';
import { usePolling } from '../components/usePolling';
import { useRecentHeartRate } from '../components/useRecentHeartRate';
import { MedicationSchedule } from './MedicationScreen';
import { C } from '../components/vitalsTheme';
import {
  MetricCard,
  FallCard,
  AccelCard,
  RecentHeartRateSection,
} from '../components/VitalsOverviewBlocks';

const MEASURE_COUNTDOWN_SEC = 30;

function QuickActionButton({
  icon,
  iconColor,
  iconBg,
  label,
  onPress,
}: {
  icon: any;
  iconColor: string;
  iconBg: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.78}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#fff',
        borderRadius: 14,
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: C.line,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
      }}
    >
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 9,
          backgroundColor: iconBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={17} color={iconColor} />
      </View>
      <Text
        style={{
          flexShrink: 1,
          fontSize: 13.5,
          fontWeight: '700',
          color: C.text,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const weekdays = ['', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];

function clinicTime() {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19);
}

export default function ElderlyHomeScreen({ navigation }: any) {
  const { user, logout } = useAuth();
  const { data: d } = usePolling(fetchDashboard, 3000);
  const { samples1m } = useRecentHeartRate(d);
  const hasHrData = !!(d?.heartRate && d.heartRate.value > 0);
  const hasSpo2Data = !!(d?.spo2 && d.spo2.value > 0);
  const fingerDetected = !!(d?.online && d?.fingerOn);

  const [countdownStartMs, setCountdownStartMs] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(MEASURE_COUNTDOWN_SEC);

  useEffect(() => {
    const update = setTimeout(() => {
      if (fingerDetected) {
        if (countdownStartMs === null) {
          setCountdownStartMs(Date.now());
          setSecondsLeft(MEASURE_COUNTDOWN_SEC);
        }
      } else {
        setCountdownStartMs(null);
        setSecondsLeft(MEASURE_COUNTDOWN_SEC);
      }
    }, 0);
    return () => clearTimeout(update);
  }, [fingerDetected, countdownStartMs]);

  useEffect(() => {
    if (!fingerDetected || countdownStartMs === null) {
      return;
    }

    const tick = () => {
      const elapsedSec = Math.floor((Date.now() - countdownStartMs) / 1000);
      setSecondsLeft(Math.max(0, MEASURE_COUNTDOWN_SEC - elapsedSec));
    };

    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [fingerDetected, countdownStartMs]);

  const hrBadgeLabel =
    !hasHrData && fingerDetected
      ? `Đang đo chỉ số (${secondsLeft}s)`
      : undefined;
  const hrBadgeStatus = !hasHrData && fingerDetected ? "NORMAL" : undefined;

  const spo2Measuring = fingerDetected && !hasSpo2Data;
  const spo2BadgeLabel = spo2Measuring ? "Giữ tay ổn định" : undefined;
  const spo2BadgeStatus = spo2Measuring ? "NORMAL" : undefined;
  const people = useBookablePatients();
  const patientId = people.selected?.patientId;
  const focused = useIsFocused();
  const [now, setNow] = useState(clinicTime);
  const [appointments, setAppointments] = useState<Appointment[] | null>(null);
  const [appointmentError, setAppointmentError] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!focused) return;
    const tick = () => setNow(clinicTime());
    tick();
    const timer = setInterval(tick, 60000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        tick();
        setRefresh(value => value + 1);
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [focused]);

  useEffect(() => {
    if (!focused || patientId === undefined) return;
    let active = true;
    fetchAppointments(patientId).then(list => {
      if (!active) return;
      setAppointments(list);
      setAppointmentError(false);
    }).catch(() => {
      if (active) setAppointmentError(true);
    });
    return () => { active = false; };
  }, [focused, patientId, refresh]);


  const names = user?.fullName.trim().split(/\s+/) ?? [];
  const title = user?.gender === 'Female' ? 'bà' : user?.gender === 'Male' ? 'ông' : '';
  const greeting = title
    ? `Chào ${title} ${names.at(-1)}, chúc ${title} một ngày khỏe!`
    : `Xin chào ${names.at(-1) ?? ''}, chúc một ngày khỏe!`;
  const initials = names.length > 1 ? names[0][0] + names[names.length - 1][0] : names[0]?.[0];
  const today = datePart(now);
  const next = appointments?.filter(a => a.status === 'Booked' && a.end >= now)
    .sort((a, b) => a.start.localeCompare(b.start))[0];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.blue }}>
      <ScrollView style={{ backgroundColor: C.bg }}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.initials}>{initials?.toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.greeting}>{greeting}</Text>
            <Text style={styles.date}>{weekdays[isoWeekday(today)]}, {today.split('-').reverse().join('/')}</Text>
          </View>
          <NotificationBell />
          <TouchableOpacity style={styles.headerButton} accessibilityRole="button" accessibilityLabel="Đăng xuất"
            onPress={() => Alert.alert(user?.fullName ?? 'Tài khoản', 'Xác nhận đăng xuất?', [
              { text: 'Hủy', style: 'cancel' },
              { text: 'Đăng xuất', style: 'destructive', onPress: logout },
            ])}>
            <Ionicons name="log-out-outline" size={22} color="#fff" />
          </TouchableOpacity>
        </View>
        <View style={styles.content}>
          <MedicationSchedule home people={people} />
          <Card style={styles.appointment}>
            <View style={styles.row}>
              <Text style={[styles.title, { flex: 1 }]}>Lịch khám sắp tới</Text>
              <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => navigation.navigate('Appointments')}>
                <Text style={styles.link}>Xem tất cả</Text>
              </TouchableOpacity>
            </View>
            {people.error || appointmentError ? (
              <Text style={styles.subtitle}>Chưa tải được lịch khám. Bấm “Xem tất cả” để kiểm tra lại.</Text>
            ) : people.loading || (patientId !== undefined && !appointments) ? (
              <Text style={styles.subtitle}>Đang tải lịch khám…</Text>
            ) : patientId === undefined ? (
              <Text style={styles.subtitle}>Chưa tìm thấy hồ sơ.</Text>
            ) : next ? (
              <View style={styles.row}>
                <View style={styles.calendar}><Ionicons name="calendar-outline" color="#6142CE" size={22} /></View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.title}>{/^(BS\.?|Bác sĩ)\s/i.test(next.doctorName) ? next.doctorName : 'BS. ' + next.doctorName}</Text>
                  <Text style={styles.subtitle}>{weekdays[isoWeekday(datePart(next.start))]}, {dayMonth(datePart(next.start))} lúc {timePart(next.start)}</Text>
                </View>
              </View>
            ) : <Text style={styles.subtitle}>Chưa có lịch khám sắp tới.</Text>}
          </Card>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <QuickActionButton
              icon="pulse"
              iconColor={C.red}
              iconBg={C.redSoft}
              label="Chỉ số sức khoẻ"
              onPress={() => navigation.navigate('Health')}
            />
            <QuickActionButton
              icon="warning-outline"
              iconColor={C.amber}
              iconBg="#FEF3C7"
              label="Lịch sử SOS"
              onPress={() => navigation.navigate('FallHistory')}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <MetricCard
              icon="pulse"
              title="Nhịp tim"
              unit="bpm"
              m={d?.heartRate}
              color={C.red}
              measuring={fingerDetected}
              badgeLabel={hrBadgeLabel}
              badgeStatus={hrBadgeStatus}
            />
            <MetricCard
              icon="water-outline"
              title="SpO₂"
              unit="%"
              m={d?.spo2}
              color={C.green}
              measuring={spo2Measuring}
              badgeLabel={spo2BadgeLabel}
              badgeStatus={spo2BadgeStatus}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <FallCard d={d} />
            <AccelCard d={d} />
          </View>

          <RecentHeartRateSection samples={samples1m} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <QuickActionButton icon="create-outline" iconColor={C.blue} iconBg={C.blueSoft}
              label="Báo triệu chứng" onPress={() => navigation.navigate('SymptomReport')} />
            <QuickActionButton icon="chatbubbles-outline" iconColor={C.green} iconBg={C.greenSoft}
              label="Phản hồi bác sĩ" onPress={() => navigation.navigate('SymptomHistory')} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <QuickActionButton icon="people-outline" iconColor={C.blue} iconBg={C.blueSoft}
              label="Người thân" onPress={() => navigation.navigate('FamilyLinks')} />
          </View>

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: C.blue, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 56 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 18, color: C.blue, fontWeight: '800' },
  greeting: { color: 'white', fontSize: 18, fontWeight: '700' },
  date: { fontSize: 14, color: '#F0F6FF' },
  headerButton: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#FFFFFF29', alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: 10, top: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF5050', borderWidth: 1, borderColor: C.blue },
  content: { marginTop: -40, paddingHorizontal: 14, paddingBottom: 24, gap: 12 },
  appointment: { paddingTop: 4, paddingHorizontal: 14, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 17, fontWeight: '700', color: C.text },
  subtitle: { fontSize: 15, color: '#465775' },
  action: { minHeight: 44, justifyContent: 'center' },
  link: { color: '#174CB0', fontSize: 15, fontWeight: '700' },
  calendar: { padding: 11, backgroundColor: '#EEEAFE', borderRadius: 12 },
  overlay: { flex: 1, justifyContent: 'center', padding: 18, backgroundColor: '#14213D66' },
  panel: { maxHeight: '78%', padding: 18, backgroundColor: 'white', borderRadius: 16 },
  message: { gap: 5, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line },
});
