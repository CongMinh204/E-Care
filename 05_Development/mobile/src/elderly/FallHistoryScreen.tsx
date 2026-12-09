import { ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fetchAlerts, type LiveAlert } from '../api/common/watch';
import { usePolling } from '../components/usePolling';
import { C } from '../components/vitalsTheme';
import { Card } from '../components/Card';
import ScreenHeader from '../components/ScreenHeader';

const GREY = { fg: '#475569', bg: '#E5E9F0' };

const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function Chip({ text, fg, bg }: { text: string; fg: string; bg: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: bg,
      borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />
      <Text style={{ color: fg, fontWeight: '700', fontSize: 12 }}>{text}</Text>
    </View>
  );
}

// OPEN = not cancelled on the watch -> the family is alerted
// ACKNOWLEDGED = a family member acknowledged the alert
// RESOLVED = cancelled on the watch or resolved by the doctor
function describe(a: LiveAlert) {
  if (a.status === 'RESOLVED')
    return { chip: { text: 'Đã hủy', ...GREY }, icon: GREY, note: 'Cảnh báo được hủy trên đồng hồ.' };
  if (a.status === 'ACKNOWLEDGED')
    return { chip: { text: 'Đã xác nhận', fg: C.green, bg: C.greenSoft },
      icon: { fg: C.amber, bg: C.amberSoft }, note: 'Người thân đã xác nhận nhận cảnh báo.' };
  return { chip: { text: 'Không xác nhận', fg: C.red, bg: C.redSoft },
    icon: { fg: C.red, bg: C.redSoft }, note: 'Hệ thống đã gửi cảnh báo cho người thân.' };
}

function Item({ a }: { a: LiveAlert }) {
  const s = describe(a);
  const title = a.type === 'SOS' ? 'SOS' : 'Té ngã';
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: s.icon.bg,
          alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="warning-outline" size={22} color={s.icon.fg} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{title}</Text>
          <Text style={{ color: C.sub }}>{fmt(a.createdAt)}</Text>
        </View>
        <Chip {...s.chip} />
      </View>
      <Text style={{ color: C.sub, marginTop: 10, fontSize: 15 }}>{s.note}</Text>
    </Card>
  );
}

export default function FallHistoryScreen({ navigation }: any) {
  const { data } = usePolling(fetchAlerts, 5000);
  const list = (data ?? []).filter(a => a.type === 'FALL' || a.type === 'SOS');

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScreenHeader title="Lịch sử té ngã và SOS" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <View style={{ backgroundColor: C.greenSoft, borderRadius: 16, padding: 16,
          flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Ionicons name="watch-outline" size={24} color={C.green} />
          <Text style={{ flex: 1, color: C.text, fontSize: 15, lineHeight: 22 }}>
            Té ngã và SOS do <Text style={{ fontWeight: '800' }}>đồng hồ</Text> gửi.
            Nếu bạn không bấm nút trên đồng hồ để báo "tôi ổn" kịp thời, hệ thống sẽ báo động cho người thân.
          </Text>
        </View>

        {list.map(a => <Item key={a.id} a={a} />)}

        {list.length === 0 && (
          <Text style={{ textAlign: 'center', color: C.sub, marginTop: 40 }}>
            Chưa có lần té ngã hoặc SOS nào.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}
