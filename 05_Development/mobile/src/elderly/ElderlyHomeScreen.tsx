import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchDashboard } from '../api/common/watch';
import { useAuth } from '../auth/auth-context';
import { usePolling } from '../components/usePolling';
import { useRecentHeartRate } from '../components/useRecentHeartRate';
import { useI18n } from '../i18n/context';
import { LogoutButton } from '../components/LogoutButton';
import { NotificationBell } from '../components/NotificationBell';
import { C } from '../components/vitalsTheme';
import {
  MetricCard,
  FallCard,
  AccelCard,
  RecentHeartRateSection,
} from '../components/VitalsOverviewBlocks';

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

export default function ElderlyHomeScreen({ navigation }: any) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: d } = usePolling(fetchDashboard, 3000);
  const { samples1m } = useRecentHeartRate(d);
  const isMeasuring = !!(d?.online && d?.fingerOn);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: C.blue }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: 16,
          }}
        >
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={{ color: '#D6E3FF', fontSize: 14, fontWeight: '500' }}>
              {t('home.greeting')}
            </Text>
            <Text
              style={{
                color: '#fff',
                fontSize: 23,
                fontWeight: '800',
                marginTop: 2,
              }}
              numberOfLines={1}
            >
              {user?.fullName ?? d?.patient?.name ?? ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <NotificationBell />
            <LogoutButton />
          </View>
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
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
          <QuickActionButton
            icon="create-outline"
            iconColor={C.blue}
            iconBg={C.blueSoft}
            label="Báo triệu chứng"
            onPress={() => navigation.navigate('SymptomReport')}
          />
          <QuickActionButton
            icon="chatbubbles-outline"
            iconColor={C.green}
            iconBg={C.greenSoft}
            label="Phản hồi bác sĩ"
            onPress={() => navigation.navigate('SymptomHistory')}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <MetricCard
            icon="pulse"
            title="Nhịp tim"
            unit="bpm"
            m={d?.heartRate}
            color={C.red}
            measuring={isMeasuring}
          />
          <MetricCard
            icon="water-outline"
            title="SpO₂"
            unit="%"
            m={d?.spo2}
            color={C.green}
            measuring={isMeasuring}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <FallCard d={d} />
          <AccelCard d={d} />
        </View>

        <RecentHeartRateSection samples={samples1m} />

        {/* Shortcuts from the M5 branch (symptom history, family links), in the same style as the top row. */}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <QuickActionButton
            icon="chatbubble-ellipses-outline"
            iconColor={C.blue}
            iconBg={C.blueSoft}
            label="Triệu chứng"
            onPress={() => navigation.navigate('SymptomHistory')}
          />
          <QuickActionButton
            icon="people-outline"
            iconColor={C.green}
            iconBg={C.greenSoft}
            label="Người thân"
            onPress={() => navigation.navigate('FamilyLinks')}
          />
        </View>
      </ScrollView>
    </View>
  );
}