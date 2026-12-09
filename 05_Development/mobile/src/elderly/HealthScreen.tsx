import { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fetchDashboard, fetchVitalHistory } from '../api/common/watch';
import { usePolling } from '../components/usePolling';
import { C } from '../components/vitalsTheme';
import { Card } from '../components/Card';
import Badge from '../components/Badge';
import HeartChart from '../components/HeartChart';
import ScreenHeader from '../components/ScreenHeader';

const TABS = ['Nhịp tim', 'SpO₂'] as const;

const hhmm = (t: number | string) =>
  new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

function Row({ icon, fg, bg, label, value, first }:
  { icon: any; fg: string; bg: string; label: string; value: string; first?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14,
      borderTopWidth: first ? 0 : 1, borderColor: C.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: bg,
        alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={20} color={fg} />
      </View>
      <Text style={{ color: C.text, fontSize: 16, flex: 1 }}>{label}</Text>
      <Text style={{ color: C.text, fontSize: 16, fontWeight: '800' }}>{value}</Text>
    </View>
  );
}

export default function HealthScreen({ navigation }: any) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Nhịp tim');
  const metric = tab === 'SpO₂' ? 'spo2' : 'hr';

  const { data: d } = usePolling(fetchDashboard, 3000);
  const { data: h } = usePolling(() => fetchVitalHistory(metric), 10000);

  const pts = h?.points ?? [];
  const peak = pts.reduce<{ t: number; v: number } | null>((p, c) => (!p || c.v > p.v ? c : p), null);
  const hasAbnormal = metric === 'hr' && !!peak && peak.v > 120;
  const updated = d?.updatedAt ? hhmm(d.updatedAt) : '--:--';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScreenHeader title="Chỉ số sức khoẻ" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', backgroundColor: '#E3E9F4', borderRadius: 14, padding: 4 }}>
          {TABS.map(t => (
            <TouchableOpacity key={t} onPress={() => setTab(t)} style={{ flex: 1, paddingVertical: 10,
              borderRadius: 10, backgroundColor: tab === t ? '#fff' : 'transparent', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', color: tab === t ? C.text : C.sub, fontSize: 14 }}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: C.text, flex: 1 }}>{tab} 24 giờ qua</Text>
            {hasAbnormal && <Badge status="WARNING" label="Có đỉnh bất thường" />}
          </View>
          <HeartChart points={pts} normal={metric === 'hr' ? [60, 100] : [94, 100]} />
          <Text style={{ color: C.sub, marginTop: 8 }}>
            Vùng xanh là khoảng bình thường ({metric === 'hr' ? '60 đến 100 bpm' : '94 đến 100%'}).
            {hasAbnormal && peak ? ` Chấm đỏ: ${peak.v} bpm lúc ${hhmm(peak.t)}.` : ''}
          </Text>
        </Card>

        <Card>
          <Text style={{ fontSize: 18, fontWeight: '800', color: C.text }}>Chỉ số mới nhất</Text>
          <Text style={{ color: C.sub, marginVertical: 6 }}>Đo lúc {updated} từ đồng hồ thông minh</Text>
          <Row first icon="water-outline" fg={C.green} bg={C.greenSoft} label="SpO₂"
            value={d && d.spo2.value > 0 ? `${d.spo2.value} %` : '--'} />
          <Row icon="pulse" fg={C.red} bg={C.redSoft} label="Nhịp tim"
            value={d && d.heartRate.value > 0 ? `${d.heartRate.value} bpm` : '--'} />
        </Card>
      </ScrollView>
    </View>
  );
}
