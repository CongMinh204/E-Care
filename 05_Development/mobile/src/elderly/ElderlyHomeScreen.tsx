import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchDashboard } from '../api/common/watch';
import { useAuth } from '../auth/auth-context';
import { usePolling } from '../components/usePolling';
import { C } from '../components/vitalsTheme';
import { Card } from '../components/Card';
import { LogoutButton } from '../components/LogoutButton';

function Big({ icon, color, label, value, unit }:
  { icon: any; color: string; label: string; value: string; unit: string }) {
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={icon} size={20} color={color} />
        <Text style={{ color: C.sub, fontWeight: '600', fontSize: 16 }}>{label}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 8 }}>
        <Text style={{ fontSize: 40, fontWeight: '800', color: C.text }}>{value}</Text>
        <Text style={{ color: C.sub, marginBottom: 8, marginLeft: 4, fontSize: 16 }}>{unit}</Text>
      </View>
    </Card>
  );
}

function NavButton({ icon, text, onPress }: { icon: any; text: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8}
      style={{ backgroundColor: C.card, borderRadius: 16, padding: 20, flexDirection: 'row',
        alignItems: 'center', gap: 14 }}>
      <Ionicons name={icon} size={26} color={C.blue} />
      <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: C.text }}>{text}</Text>
      <Ionicons name="chevron-forward" size={22} color={C.sub} />
    </TouchableOpacity>
  );
}

export default function ElderlyHomeScreen({ navigation }: any) {
  const { user } = useAuth();
  const { data: d, error } = usePolling(fetchDashboard, 3000);
  const online = !!d?.online;
  const danger = online && (d!.fall || d!.sos);

  const headline = error ? error
    : !online ? 'Đồng hồ chưa kết nối'
    : d!.fall ? 'Phát hiện té ngã'
    : d!.sos ? 'Đang gọi SOS'
    : 'Bạn đang ổn';
  const hint = danger ? 'Nếu bạn ổn, bấm 1 lần vào nút trên đồng hồ để hủy.'
    : online ? 'Đồng hồ đang theo dõi sức khoẻ của bạn.'
    : 'Hãy kiểm tra đồng hồ đã bật và cắm nguồn.';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: danger ? C.red : C.blue }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 20, gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: '#D6E3FF', fontSize: 16 }}>Xin chào</Text>
            <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>
              {d?.patient.name ?? user?.fullName}
            </Text>
          </View>
          <LogoutButton />
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Card>
          <Text style={{ fontSize: 24, fontWeight: '800', color: danger ? C.red : C.text }}>{headline}</Text>
          <Text style={{ color: C.sub, fontSize: 16, marginTop: 6 }}>{hint}</Text>
        </Card>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Big icon="pulse" color={C.red} label="Nhịp tim" unit="bpm"
            value={online && d!.heartRate.value > 0 ? String(d!.heartRate.value) : '--'} />
          <Big icon="water-outline" color={C.green} label="SpO₂" unit="%"
            value={online && d!.spo2.value > 0 ? String(d!.spo2.value) : '--'} />
        </View>

        <NavButton icon="heart-outline" text="Chỉ số sức khoẻ" onPress={() => navigation.navigate('Health')} />
        <NavButton icon="warning-outline" text="Lịch sử té ngã và SOS"
          onPress={() => navigation.navigate('FallHistory')} />
        <NavButton icon="chatbubble-ellipses-outline" text="Triệu chứng và phản hồi"
          onPress={() => navigation.navigate('SymptomHistory')} />
        <NavButton icon="people-outline" text="Người thân (Liên kết)"
          onPress={() => navigation.navigate('FamilyLinks')} />
      </ScrollView>
    </View>
  );
}
