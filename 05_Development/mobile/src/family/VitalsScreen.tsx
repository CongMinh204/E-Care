import { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchDashboard, fetchVitalHistory } from '../api/common/watch';
import { usePolling } from '../components/usePolling';
import { useGHistory } from '../components/useGHistory';
import { C } from '../components/vitalsTheme';
import { Card } from '../components/Card';
import Badge from '../components/Badge';
import HeartChart from '../components/HeartChart';
import Sparkline from '../components/Sparkline';

const TABS = ['Nhịp tim', 'SpO₂', 'Té ngã'] as const;
const PURPLE = '#6B4FC8';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14,
      borderTopWidth: 1, borderColor: C.line }}>
      <Text style={{ color: C.text, fontSize: 16 }}>{label}</Text>
      <Text style={{ color: C.text, fontSize: 16, fontWeight: '800' }}>{value}</Text>
    </View>
  );
}

export default function VitalsScreen() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Nhịp tim');
  const isFall = tab === 'Té ngã';
  const metric = tab === 'SpO₂' ? 'spo2' : 'hr';

  const { data: d } = usePolling(fetchDashboard, 3000);
  const { data: h } = usePolling(() => fetchVitalHistory(metric), 10000);
  const gHist = useGHistory(d?.accel.g, 40);

  const pts = h?.points ?? [];
  const hasAbnormal = metric === 'hr' && pts.some(p => p.v > 120);
  const online = !!d?.online;
  const updated = d?.updatedAt
    ? new Date(d.updatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : '--:--';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: C.text, padding: 16 }}>Chỉ số sinh tồn</Text>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 12 }}>
        <View style={{ flexDirection: 'row', backgroundColor: '#E3E9F4', borderRadius: 14, padding: 4 }}>
          {TABS.map(t => (
            <TouchableOpacity key={t} onPress={() => setTab(t)} style={{ flex: 1, paddingVertical: 10,
              borderRadius: 10, backgroundColor: tab === t ? '#fff' : 'transparent', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', color: tab === t ? C.text : C.sub, fontSize: 13 }}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Card>
          {isFall ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: C.text, flex: 1 }}>Gia tốc trực tiếp</Text>
                <Badge status={!online ? 'NONE' : d!.fall ? 'CRITICAL' : 'NORMAL'}
                  label={!online ? 'Chưa có dữ liệu' : d!.fall ? 'Phát hiện té ngã' : 'Không té ngã'} />
              </View>
              <View style={{ alignItems: 'center', marginVertical: 16 }}>
                <Sparkline data={online ? gHist : []} color={PURPLE} w={300} h={120} />
              </View>
              <Text style={{ color: C.sub }}>
                Đứng yên khoảng 1 g. Té ngã là rơi tự do (dưới 0,4 g) rồi va chạm mạnh (trên 2,5 g).
                Biểu đồ cập nhật mỗi 3 giây.
              </Text>
            </>
          ) : (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: C.text, flex: 1 }}>{tab} 24 giờ qua</Text>
                {hasAbnormal && <Badge status="WARNING" label="Có đỉnh bất thường" />}
              </View>
              <HeartChart points={pts} normal={metric === 'hr' ? [60, 100] : [94, 100]} />
              <Text style={{ color: C.sub, marginTop: 8 }}>
                Vùng xanh là khoảng bình thường ({metric === 'hr' ? '60 đến 100 bpm' : '94 đến 100%'}).
              </Text>
            </>
          )}
        </Card>

        <Card>
          <Text style={{ fontSize: 18, fontWeight: '800', color: C.text }}>Chỉ số mới nhất</Text>
          <Text style={{ color: C.sub, marginVertical: 6 }}>Đo lúc {updated} từ đồng hồ thông minh</Text>
          <Row label="Nhịp tim" value={d && d.heartRate.value > 0 ? `${d.heartRate.value} bpm` : '--'} />
          <Row label="SpO₂" value={d && d.spo2.value > 0 ? `${d.spo2.value} %` : '--'} />
          <Row label="Gia tốc" value={online ? `${d!.accel.g.toFixed(2)} g` : '--'} />
          <Row label="Té ngã" value={!online ? '--' : d!.fall ? 'Phát hiện!' : 'Không'} />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}