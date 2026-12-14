import { Alert, Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../api/client';
import { acknowledgeAlert, fetchAlerts, fetchDashboard, type LiveAlert } from '../api/common/watch';
import { errorKey, useI18n } from '../i18n/context';
import { usePolling } from '../components/usePolling';
import { C, statusStyle } from '../components/vitalsTheme';
import { Card } from '../components/Card';

const EMERGENCY_115_PHONE = '115';

const fmt = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('vi-VN')} · ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
};

function Chip({ text, fg, bg }: { text: string; fg: string; bg: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: bg,
      borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />
      <Text style={{ color: fg, fontWeight: '700', fontSize: 12 }}>{text}</Text>
    </View>
  );
}

const icon = (t: string) =>
  t === 'SPO2_LOW' || t === 'SPO2' ? 'water-outline'
    : t === 'HEART_RATE_HIGH' || t === 'HEART_RATE' ? 'pulse' : 'warning-outline';

export default function AlertsScreen() {
  const { t } = useI18n();
  const { data, error, reload } = usePolling(fetchAlerts, 3000);
  const { data: watch } = usePolling(fetchDashboard, 10000);

  const phone = watch?.patient.phone ?? null;
  const doctorPhone = watch?.doctorPhone ?? null;
  const doctorName = watch?.doctorName ?? 'Bác sĩ';

  const callNumber = (rawPhone: string) => {
    const cleaned = rawPhone.replace(/\s+/g, '');
    void Linking.openURL(`tel:${cleaned}`);
  };

  const ack = async (id: number) => {
    try {
      await acknowledgeAlert(id);
      void reload();
    } catch (e) {
      Alert.alert('Chưa xác nhận được', t(errorKey(e instanceof ApiError ? e.code : 'UNKNOWN_ERROR')));
    }
  };
  const list = data ?? [];

  const OpenCard = ({ a }: { a: LiveAlert }) => (
    <View style={{ borderWidth: 2, borderColor: C.red, borderRadius: 18 }}>
      <Card style={{ borderRadius: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: C.text, flex: 1 }}>{a.title}</Text>
          <View><Chip text="Nghiêm trọng" fg={C.red} bg={C.redSoft} /></View>
        </View>
        <Text style={{ color: C.sub, marginVertical: 8 }}>Hôm nay, {fmt(a.createdAt).split('· ')[1]} · Trạng thái: Đang mở</Text>
        <Text style={{ color: C.text, fontSize: 16, marginBottom: 14 }}>{a.message}</Text>

        <TouchableOpacity onPress={() => void ack(a.id)}
          style={{ backgroundColor: C.blue, borderRadius: 14, padding: 16, flexDirection: 'row',
            justifyContent: 'center', gap: 8 }}>
          <Ionicons name="checkmark" size={20} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Xác nhận đã nhận cảnh báo</Text>
        </TouchableOpacity>

        {phone && (
          <TouchableOpacity onPress={() => callNumber(phone)}
            style={{ backgroundColor: C.blueSoft, borderRadius: 14, padding: 16, marginTop: 10,
              flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Ionicons name="call-outline" size={20} color={C.blue} />
            <Text style={{ color: C.blue, fontWeight: '800', fontSize: 16 }}>
              Gọi cho {watch?.patient.name}
            </Text>
          </TouchableOpacity>
        )}

        {doctorPhone && (
          <TouchableOpacity onPress={() => callNumber(doctorPhone)}
            style={{ backgroundColor: C.greenSoft, borderRadius: 14, padding: 16, marginTop: 10,
              flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Ionicons name="medkit-outline" size={20} color={C.green} />
            <Text style={{ color: C.green, fontWeight: '800', fontSize: 16 }}>
              Gọi cho BS.{doctorName}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity onPress={() => callNumber(EMERGENCY_115_PHONE)}
          style={{ backgroundColor: C.redSoft, borderRadius: 14, padding: 16, marginTop: 10,
            flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <Ionicons name="call" size={20} color={C.red} />
          <Text style={{ color: C.red, fontWeight: '800', fontSize: 16 }}>
            Gọi cấp cứu 115
          </Text>
        </TouchableOpacity>
      </Card>
    </View>
  );

  const Item = ({ a }: { a: LiveAlert }) => {
    const sev = statusStyle(a.severity);
    const done = a.status === 'RESOLVED';
    return (
      <Card>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: sev.bg,
            alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon(a.type) as any} size={22} color={sev.fg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{a.title}</Text>
            <Text style={{ color: C.sub, marginTop: 2 }}>{fmt(a.createdAt)}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <Chip text={sev.label} fg={sev.fg} bg={sev.bg} />
          {done
            ? <Chip text="Đã xử lý" fg={C.green} bg={C.greenSoft} />
            : <Chip text="Đã xác nhận" fg={C.blue} bg={C.blueSoft} />}
        </View>
      </Card>
    );
  };

  const open = list.filter(a => a.status === 'OPEN');
  const rest = list.filter(a => a.status !== 'OPEN');

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: C.text, padding: 16 }}>Cảnh báo</Text>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 12 }}>
        {open.map(a => <OpenCard key={a.id} a={a} />)}
        {rest.map(a => <Item key={a.id} a={a} />)}
        {list.length === 0 && (
          <Text style={{ textAlign: 'center', color: C.sub, marginTop: 40 }}>{error ?? 'Chưa có cảnh báo nào.'}</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
