import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchDashboard, type Dashboard, type Metric } from '../api/common/watch';
import { useAuth } from '../auth/auth-context';
import { usePolling } from '../components/usePolling';
import { useI18n } from '../i18n/context';
import { LogoutButton } from '../components/LogoutButton';

/** "Trần Văn Hùng" -> "VH" (last two words). */
const userInitials = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).slice(-2).map(w => w.charAt(0)).join('').toUpperCase();
import { useGHistory } from '../components/useGHistory';
import { C } from '../components/vitalsTheme';
import { Card } from '../components/Card';
import Badge from '../components/Badge';
import Sparkline from '../components/Sparkline';

const PURPLE = '#6B4FC8';

const hhmm = (t: number | string) =>
  new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

function MetricCard({ icon, title, unit, m, color }:
  { icon: any; title: string; unit: string; m?: Metric; color: string }) {
  const has = !!m && m.value > 0;
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={icon} size={18} color={color} />
        <Text style={{ color: C.sub, fontWeight: '600' }}>{title}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 6 }}>
        <Text style={{ fontSize: 32, fontWeight: '800', color: C.text }}>{has ? m!.value : '--'}</Text>
        <Text style={{ color: C.sub, marginBottom: 6, marginLeft: 4 }}>{unit}</Text>
      </View>
      <Sparkline data={has ? m!.spark : []} color={color} w={110} />
      <View style={{ marginTop: 8 }}>
        <Badge status={m?.status ?? 'NONE'} />
      </View>
    </Card>
  );
}

function FallCard({ d }: { d?: Dashboard | null }) {
  const online = !!d?.online;
  const status = !online ? 'NONE' : d!.fall || d!.sos ? 'CRITICAL' : d!.help ? 'WARNING' : 'NORMAL';
  const label = !online ? 'Chưa có dữ liệu'
    : d!.fall ? 'Phát hiện té ngã'
    : d!.sos ? 'Đang SOS'
    : d!.help ? 'Cần hỗ trợ'
    : 'An toàn';
  const big = !online ? '--' : d!.fall ? 'Đã ngã!' : d!.sos ? 'SOS' : 'Ổn định';
  const color = status === 'CRITICAL' ? C.red : status === 'WARNING' ? C.amber : C.green;
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="warning-outline" size={18} color={color} />
        <Text style={{ color: C.sub, fontWeight: '600' }}>Té ngã</Text>
      </View>
      <Text style={{ fontSize: 24, fontWeight: '800', color: C.text, marginTop: 10, minHeight: 66 }}>
        {big}
      </Text>
      <Badge status={status} label={label} />
    </Card>
  );
}

function AccelCard({ d }: { d?: Dashboard | null }) {
  const hist = useGHistory(d?.accel.g);
  const has = !!d?.online;
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="speedometer-outline" size={18} color={PURPLE} />
        <Text style={{ color: C.sub, fontWeight: '600' }}>Gia tốc</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 6 }}>
        <Text style={{ fontSize: 32, fontWeight: '800', color: C.text }}>
          {has ? d!.accel.g.toFixed(2) : '--'}
        </Text>
        <Text style={{ color: C.sub, marginBottom: 6, marginLeft: 4 }}>g</Text>
      </View>
      <Sparkline data={has ? hist : []} color={PURPLE} w={110} />
      <View style={{ marginTop: 8 }}>
        <Badge status={has ? 'NORMAL' : 'NONE'}
          label={has ? `Đỉnh ${d!.accel.max.toFixed(1)} g` : 'Chưa có dữ liệu'} />
      </View>
    </Card>
  );
}

export default function HomeScreen({ navigation }: any) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: d, error } = usePolling(fetchDashboard, 3000);
  const updated = d?.updatedAt ? hhmm(d.updatedAt) : '--:--';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: C.blue }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff',
            alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.blue, fontWeight: '800', fontSize: 18 }}>{userInitials(user?.fullName ?? '')}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>{t('home.greeting')}, {user?.fullName}</Text>
            <Text style={{ color: '#D6E3FF' }}>Theo dõi người thân của bạn</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('Alerts')}
            style={{ backgroundColor: '#3B74E0', padding: 12, borderRadius: 14 }}>
            <Ionicons name="notifications-outline" size={22} color="#fff" />
            {!!d?.openAlertCount && (
              <View style={{ position: 'absolute', top: 8, right: 8, width: 9, height: 9,
                borderRadius: 5, backgroundColor: '#FF5A4F' }} />
            )}
          </TouchableOpacity>
          <LogoutButton />
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.blueSoft,
              alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.blue, fontWeight: '800' }}>{d?.patient.initials ?? '--'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: C.text }}>
                {d?.patient.name ?? '...'}
              </Text>
              <Text style={{ color: C.sub }}>
                {d
                  ? `${d.patient.age !== null ? `${d.patient.age} tuổi · ` : ''}Đo lúc ${updated} từ đồng hồ`
                  : error ?? 'Đang tải...'}
              </Text>
            </View>
          </View>
          <View style={{ marginTop: 10 }}>
            <Badge status={d?.online ? 'NORMAL' : 'NONE'}
              label={error ? error : d?.online ? 'Đang theo dõi' : 'Đồng hồ ngoại tuyến'} />
          </View>
        </Card>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <MetricCard icon="pulse" title="Nhịp tim" unit="bpm" m={d?.heartRate} color={C.red} />
          <MetricCard icon="water-outline" title="SpO₂" unit="%" m={d?.spo2} color={C.green} />
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <FallCard d={d} />
          <AccelCard d={d} />
        </View>

        {d?.openAlert && (
          <TouchableOpacity onPress={() => navigation.navigate('Alerts')} activeOpacity={0.8}>
            <View style={{ backgroundColor: C.redSoft, borderRadius: 16, padding: 16,
              flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Ionicons name="warning-outline" size={24} color={C.red} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.red, fontWeight: '800', fontSize: 16 }}>
                  {d.openAlertCount} cảnh báo đang mở
                </Text>
                <Text style={{ color: C.red }}>
                  {d.openAlert.title} lúc {hhmm(d.openAlert.createdAt)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.red} />
            </View>
          </TouchableOpacity>
        )}

        <TouchableOpacity onPress={() => navigation.navigate('Appointments')} activeOpacity={0.8}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name="calendar-outline" size={24} color={C.blue} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: C.text }}>{t('home.appointmentsShortcut')}</Text>
              <Text style={{ color: C.sub }}>{t('home.appointmentsShortcutHint')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.sub} />
          </Card>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate('FamilyLinks')} activeOpacity={0.8}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name="people-outline" size={24} color={C.blue} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: C.text }}>Liên kết người cao tuổi</Text>
              <Text style={{ color: C.sub }}>Gửi yêu cầu, xác nhận hoặc hủy liên kết</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.sub} />
          </Card>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}