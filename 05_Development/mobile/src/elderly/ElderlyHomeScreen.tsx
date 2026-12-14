import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchAppointments } from '../api/common/appointments';
import { fetchProfile } from '../api/common/profile';
import { fetchDashboard } from '../api/common/watch';
import { useAuth } from '../auth/auth-context';
import { AppointmentCard } from '../components/AppointmentCard';
import { NotificationBell } from '../components/NotificationBell';
import { ProfileAvatarButton } from '../components/ProfileAvatarButton';
import { isoWeekday, nowLocal } from '../components/dates';
import { usePolling } from '../components/usePolling';
import { useBookablePatients } from '../components/useBookablePatients';
import { C } from '../components/vitalsTheme';
import { MedicationSchedule } from './MedicationScreen';
import { useI18n } from '../i18n/context';
import type { MessageKey } from '../i18n/vi';
import type { Appointment } from '../types/appointment';
import type { Gender } from '../types/profile';

/** "Nguyễn Thị Lan" -> "Lan" */
const givenName = (fullName: string) => fullName.trim().split(/\s+/).pop() ?? '';

/** Today as "Chủ Nhật, 06/12/2026" (weekday name in the current language). */
function todayText(t: (key: MessageKey) => string): string {
  const today = nowLocal().slice(0, 10); // yyyy-mm-dd
  const [y, m, d] = today.split('-');
  return `${t(`weekday.long.${isoWeekday(today)}` as MessageKey)}, ${d}/${m}/${y}`;
}

interface Tile {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bg: string;
  label: MessageKey;
  route: string;
}

/** Shortcuts of the mock-up ND_TrangChu. "Phản hồi bác sĩ" keeps the doctor's replies to symptom reports reachable. */
const TILES: Tile[] = [
  { icon: 'warning-outline', color: C.amber, bg: C.amberSoft, label: 'home.tile.fall', route: 'FallHistory' },
  { icon: 'create-outline', color: C.blue, bg: C.blueSoft, label: 'home.tile.symptom', route: 'SymptomReport' },
  { icon: 'chatbubbles-outline', color: C.green, bg: C.greenSoft, label: 'home.tile.reply', route: 'SymptomHistory' },
  { icon: 'pulse', color: C.red, bg: C.redSoft, label: 'home.tile.vitals', route: 'Health' },
  { icon: 'calendar-outline', color: C.blue, bg: C.blueSoft, label: 'home.tile.book', route: 'BookAppointment' },
  { icon: 'heart-outline', color: C.green, bg: C.greenSoft, label: 'home.tile.service', route: 'RequestCareTask' },
  { icon: 'people-outline', color: C.amber, bg: C.amberSoft, label: 'home.tile.family', route: 'FamilyLinks' },
];

/**
 * Home of an older adult (mock-up ND_TrangChu): greeting, today's medicines, next appointment, smart watch
 * status and shortcuts.
 * Today's medicines come first; vital signs are not repeated here and open from the "Chỉ số" tile.
 */
export default function ElderlyHomeScreen({ navigation }: any) {
  const { t } = useI18n();
  const { user } = useAuth();
  const people = useBookablePatients();
  const patientId = people.selected?.patientId;
  const { data: watch, error: watchError } = usePolling(fetchDashboard, 5000);
  const [gender, setGender] = useState<Gender | null>(null);
  const [next, setNext] = useState<Appointment | null>(null);

  useEffect(() => {
    fetchProfile()
      .then((p) => setGender(p.personal?.gender ?? null))
      .catch(() => setGender(null));
  }, []);

  // The next booked appointment that is not over yet; reloaded when the screen comes back into view.
  useFocusEffect(
    useCallback(() => {
      if (patientId === undefined) return;
      let cancelled = false;
      fetchAppointments(patientId)
        .then((list) => {
          if (cancelled) return;
          const now = nowLocal();
          const upcoming = list
            .filter((a) => a.status === 'Booked' && a.end >= now)
            .sort((a, b) => a.start.localeCompare(b.start));
          setNext(upcoming[0] ?? null);
        })
        .catch(() => !cancelled && setNext(null));
      return () => {
        cancelled = true;
      };
    }, [patientId]),
  );

  const greeting = t('home.hello')
    .replace(/\{title\}/g, t(`home.title.${gender ?? 'OTHER'}` as MessageKey))
    .replace('{name}', givenName(user?.fullName ?? ''))
    .replace('  ', ' ');

  const watchText = !watch
    ? watchError
      ? t('home.watch.none')
      : ''
    : watch.online
      ? t('home.watch.online')
      : t('home.watch.offline');
  const watchOn = !!watch?.online;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: C.blue }}>
        <View style={styles.header}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.greeting}>{greeting}</Text>
            <Text style={styles.date}>{todayText(t)}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <NotificationBell />
            <ProfileAvatarButton />
          </View>
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 14, gap: 14 }}>
        {/* Today's medicines (mock-up ND_TrangChu); vitals live on the Health screen, reached from the tiles. */}
        <MedicationSchedule home people={people} />

        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>{t('home.upcoming')}</Text>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Appointments')} hitSlop={8}>
            <Text style={styles.link}>{t('home.seeAll')}</Text>
          </Pressable>
        </View>
        <View style={styles.card}>
          {next ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('AppointmentDetail', { appointment: next })}
            >
              <AppointmentCard appointment={next} />
            </Pressable>
          ) : (
            <Text style={styles.empty}>{t('appointment.upcomingEmpty')}</Text>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.watchRow}>
            <View style={styles.watchIcon}>
              <Ionicons name="watch-outline" size={24} color={C.blue} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.watchTitle}>{t('home.watch')}</Text>
              {watchText !== '' && (
                <Text style={[styles.watchStatus, { color: watchOn ? C.green : C.sub }]}>{watchText}</Text>
              )}
            </View>
          </View>
          <Text style={styles.note}>{t('home.watch.note')}</Text>
        </View>

        <View style={styles.grid}>
          {TILES.map((tile) => (
            <TouchableOpacity
              key={tile.route}
              accessibilityRole="button"
              activeOpacity={0.78}
              onPress={() => navigation.navigate(tile.route)}
              style={styles.tile}
            >
              <View style={[styles.tileIcon, { backgroundColor: tile.bg }]}>
                <Ionicons name={tile.icon} size={22} color={tile.color} />
              </View>
              <Text style={styles.tileLabel}>{t(tile.label)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  greeting: { color: '#fff', fontSize: 19, fontWeight: '800', lineHeight: 26 },
  date: { color: '#D6E3FF', fontSize: 14, fontWeight: '500', marginTop: 2 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: -6 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: C.text },
  link: { color: C.blue, fontWeight: '700', fontSize: 14 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.line, gap: 10 },
  empty: { color: C.sub, fontSize: 14 },
  watchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  watchIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: C.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watchTitle: { fontSize: 16, fontWeight: '700', color: C.text },
  watchStatus: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  note: { fontSize: 13, lineHeight: 19, color: C.sub },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    width: '47.8%',
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    gap: 10,
    minHeight: 96,
    justifyContent: 'space-between',
  },
  tileIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 14.5, fontWeight: '700', color: C.text },
});
