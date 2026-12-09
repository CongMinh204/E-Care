import { useCallback } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { fetchSymptomReports, type SymptomReport } from '../api/elderly/symptomReports';
import { usePolling } from '../components/usePolling';
import { C } from '../components/vitalsTheme';
import { Card } from '../components/Card';
import ScreenHeader from '../components/ScreenHeader';

const pad = (n: number) => String(n).padStart(2, '0');

function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) return `Hôm nay, ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `Hôm qua, ${time}`;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

const LEVEL = { MILD: 'nhẹ', MODERATE: 'vừa', SEVERE: 'nặng' } as const;

function Chip({ text, fg, bg }: { text: string; fg: string; bg: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: bg,
      borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />
      <Text style={{ color: fg, fontWeight: '700', fontSize: 12 }}>{text}</Text>
    </View>
  );
}

function Item({ r }: { r: SymptomReport }) {
  const replied = r.status === 'REPLIED' && !!r.reply;
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: C.text }}>{r.symptoms.join(', ')}</Text>
          <Text style={{ color: C.sub, marginTop: 2 }}>{when(r.createdAt)}</Text>
        </View>
        {replied
          ? <Chip text="Đã phản hồi" fg={C.green} bg={C.greenSoft} />
          : <Chip text="Đã gửi" fg={C.blue} bg={C.blueSoft} />}
      </View>

      <Text style={{ color: C.sub, marginTop: 10, fontSize: 15 }}>
        {`Mức độ ${LEVEL[r.severity] ?? 'vừa'}.`}
        {replied ? '' : ' Đang chờ bác sĩ phản hồi.'}
        {r.dangerous ? ' Bạn đã đánh dấu nguy hiểm.' : ''}
      </Text>
      {!!r.note && <Text style={{ color: C.text, marginTop: 6, fontSize: 15 }}>{r.note}</Text>}

      {replied && r.reply && (
        <View style={{ backgroundColor: C.blueSoft, borderRadius: 14, padding: 14, marginTop: 12,
          flexDirection: 'row', gap: 14 }}>
          <Text style={{ color: C.blue, fontWeight: '800', marginTop: 2 }}>BS</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: C.text, fontSize: 16 }}>{r.reply.doctor}</Text>
            <Text style={{ color: C.text, fontSize: 16, marginTop: 4, lineHeight: 23 }}>{r.reply.message}</Text>
          </View>
        </View>
      )}
    </Card>
  );
}

export default function SymptomHistoryScreen({ navigation }: any) {
  const { data, error, reload } = usePolling(fetchSymptomReports, 5000);

  // Reload at once when coming back from the report screen
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const list = data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScreenHeader title="Triệu chứng và phản hồi" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <TouchableOpacity onPress={() => navigation.navigate('SymptomReport')} activeOpacity={0.85}
          style={{ backgroundColor: C.blue, borderRadius: 14, padding: 18, flexDirection: 'row',
            justifyContent: 'center', alignItems: 'center', gap: 8 }}>
          <Ionicons name="add" size={24} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>Báo triệu chứng mới</Text>
        </TouchableOpacity>

        {list.map(r => <Item key={r.id} r={r} />)}

        {list.length === 0 && (
          <Text style={{ textAlign: 'center', color: C.sub, marginTop: 40 }}>
            {error ?? 'Bạn chưa báo triệu chứng nào.'}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}
