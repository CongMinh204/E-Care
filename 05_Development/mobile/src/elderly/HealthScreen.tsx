import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  fetchDashboard,
  fetchVitalHistory,
  type MinuteSample,
  type Point,
} from '../api/common/watch';
import { usePolling } from '../components/usePolling';
import {
  useRecentHeartRate,
  getHrStats,
  TWENTY_FOUR_HOURS_MS,
} from '../components/useRecentHeartRate';
import { useMeasureCountdown } from '../components/useMeasureCountdown';
import { C } from '../components/vitalsTheme';
import { Card } from '../components/Card';
import Sparkline, { type XAxisTick } from '../components/Sparkline';
import {
  MetricCard,
  FallCard,
  AccelCard,
} from '../components/VitalsOverviewBlocks';

const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const HR_Y_TICKS = [140, 120, 100, 80, 60, 40];

const DAY_HOUR_TICKS: XAxisTick[] = [
  '00h',
  '02h',
  '04h',
  '06h',
  '08h',
  '10h',
  '12h',
  '14h',
  '16h',
  '18h',
  '20h',
  '22h',
  '24h',
].map((label, idx) => ({ label, ratio: idx / 12 }));

const vnTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: VN_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const hhmmss = (t: number | string) =>
  new Date(t).toLocaleTimeString('vi-VN', {
    timeZone: VN_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

const vnHourOf = (t: number) => {
  const parts = vnTimeFormatter.formatToParts(new Date(t));
  return Number(parts.find(p => p.type === 'hour')?.value ?? 0);
};

const timeOfDayRatio = (t: number) => {
  const parts = vnTimeFormatter.formatToParts(new Date(t));
  const hour = Number(parts.find(p => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find(p => p.type === 'minute')?.value ?? 0);
  const second = Number(parts.find(p => p.type === 'second')?.value ?? 0);
  return (hour * 60 + minute + second / 60) / 1440;
};

function HourStepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: C.bg,
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: 6,
      }}
    >
      <Text style={{ fontSize: 12, color: C.sub, fontWeight: '700' }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <TouchableOpacity
          onPress={() => onChange(Math.max(min, value - 1))}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            backgroundColor: '#fff',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="remove" size={15} color={C.text} />
        </TouchableOpacity>
        <Text
          style={{
            fontSize: 13,
            fontWeight: '800',
            color: C.text,
            minWidth: 28,
            textAlign: 'center',
          }}
        >
          {String(value).padStart(2, '0')}h
        </Text>
        <TouchableOpacity
          onPress={() => onChange(Math.min(max, value + 1))}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            backgroundColor: '#fff',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="add" size={15} color={C.text} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function MetricStatBox({
  label,
  value,
  unit,
  valueColor,
}: {
  label: string;
  value: number | null;
  unit: string;
  valueColor?: string;
}) {
  return (
    <View
      style={{
        width: '31.8%',
        backgroundColor: C.bg,
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: 7,
      }}
    >
      <Text
        style={{ fontSize: 10.5, color: C.sub, fontWeight: '600' }}
        numberOfLines={1}
      >
        {label}
      </Text>
      <Text
        style={{
          fontSize: 13.5,
          fontWeight: '800',
          color: valueColor ?? C.text,
          marginTop: 2,
        }}
        numberOfLines={1}
      >
        {value !== null ? `${value} ${unit}` : '--'}
      </Text>
    </View>
  );
}

function Filter24hCard({
  samples24h,
  startHour,
  endHour,
  onChangeStartHour,
  onChangeEndHour,
}: {
  samples24h: MinuteSample[];
  startHour: number;
  endHour: number;
  onChangeStartHour: (h: number) => void;
  onChangeEndHour: (h: number) => void;
}) {
  const filteredSamples = useMemo(() => {
    return samples24h.filter(s => {
      const h = vnHourOf(s.t);
      if (startHour <= endHour) {
        return h >= startHour && h < endHour;
      }
      return h >= startHour || h < endHour;
    });
  }, [samples24h, startHour, endHour]);

  const hrStats = useMemo(
    () =>
      getHrStats(
        filteredSamples
          .map(s => s.bpm)
          .filter(v => typeof v === 'number' && v > 0),
      ),
    [filteredSamples],
  );

  return (
    <Card style={{ padding: 11 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Text style={{ fontSize: 14.5, fontWeight: '800', color: C.text }}>
          Bộ lọc chỉ số 24h qua
        </Text>
        <Text style={{ fontSize: 11.5, color: C.sub }}>
          {filteredSamples.length} điểm
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <HourStepper
          label="Từ giờ"
          value={startHour}
          min={0}
          max={23}
          onChange={onChangeStartHour}
        />
        <HourStepper
          label="Đến giờ"
          value={endHour}
          min={1}
          max={24}
          onChange={onChangeEndHour}
        />
      </View>

      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}
      >
        <MetricStatBox
          label="Nhịp tim thấp nhất"
          value={hrStats.min}
          unit="bpm"
          valueColor={C.blue}
        />
        <MetricStatBox
          label="Nhịp tim cao nhất"
          value={hrStats.max}
          unit="bpm"
          valueColor={C.red}
        />
        <MetricStatBox
          label="Nhịp tim trung bình"
          value={hrStats.avg}
          unit="bpm"
        />
      </View>
    </Card>
  );
}

function HrChartCard({
  title,
  samples,
  color,
  hourTicks,
  mapByTimeOfDay = false,
  showSeconds = false,
}: {
  title: string;
  samples: MinuteSample[];
  color: string;
  hourTicks?: XAxisTick[];
  mapByTimeOfDay?: boolean;
  showSeconds?: boolean;
}) {
  const validSamples = useMemo(
    () => samples.filter(s => typeof s.bpm === 'number' && s.bpm > 0),
    [samples],
  );
  const bpmValues = useMemo(() => validSamples.map(s => s.bpm), [validSamples]);
  const stats = useMemo(() => getHrStats(bpmValues), [bpmValues]);

  const xRatios = useMemo(() => {
    if (!mapByTimeOfDay || validSamples.length === 0) return undefined;
    return validSamples.map(s => timeOfDayRatio(s.t));
  }, [mapByTimeOfDay, validSamples]);

  const firstTime =
    validSamples.length > 0 ? hhmmss(validSamples[0].t) : '--:--:--';
  const lastTime =
    validSamples.length > 0
      ? hhmmss(validSamples[validSamples.length - 1].t)
      : '--:--:--';

  return (
    <Card style={{ padding: 14 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Text
          style={{
            flex: 1,
            paddingRight: 8,
            fontSize: 16,
            fontWeight: '800',
            color: C.text,
          }}
        >
          {title}
        </Text>
        <Text style={{ color: C.sub, fontSize: 12 }}>{bpmValues.length} mẫu</Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: 8,
          marginBottom: 8,
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: '700', color: C.text }}>
          Thấp nhất:{' '}
          <Text style={{ color: C.blue, fontWeight: '800' }}>
            {stats.min !== null ? `${stats.min} bpm` : '--'}
          </Text>
        </Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: C.text }}>
          Cao nhất:{' '}
          <Text style={{ color: C.red, fontWeight: '800' }}>
            {stats.max !== null ? `${stats.max} bpm` : '--'}
          </Text>
        </Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: C.text }}>
          Trung bình:{' '}
          <Text style={{ color: C.text, fontWeight: '800' }}>
            {stats.avg !== null ? `${stats.avg} bpm` : '--'}
          </Text>
        </Text>
      </View>

      {bpmValues.length >= 1 ? (
        <View style={{ marginTop: 2 }}>
          <Sparkline
            data={bpmValues}
            xRatios={xRatios}
            color={color}
            height={170}
            ticks={HR_Y_TICKS}
            showScale
            hourTicks={hourTicks}
            startLabel={showSeconds ? firstTime : undefined}
            endLabel={showSeconds ? lastTime : undefined}
            highlightExtremes
          />
        </View>
      ) : (
        <Text style={{ color: C.sub, fontSize: 13, paddingVertical: 22 }}>
          Chưa có dữ liệu để vẽ biểu đồ.
        </Text>
      )}
    </Card>
  );
}

export default function HealthScreen() {
  const { data: d, error } = usePolling(fetchDashboard, 3000);
  const { persistedSamples, samples1m, lastAnchorRef } = useRecentHeartRate(d);
  const isMeasuring = !!(d?.online && d?.fingerOn);
  // Same "measuring" badges as the family home screen: a countdown while the heart rate is not ready yet.
  const secondsLeft = useMeasureCountdown(isMeasuring);
  const hrMeasuring = isMeasuring && !(d?.heartRate && d.heartRate.value > 0);
  const spo2Measuring = isMeasuring && !(d?.spo2 && d.spo2.value > 0);

  const [hrHistory24h, setHrHistory24h] = useState<Point[]>([]);
  const [startHour, setStartHour] = useState<number>(21);
  const [endHour, setEndHour] = useState<number>(22);

  useEffect(() => {
    let active = true;
    const loadHistory = async () => {
      try {
        const hrRes = await fetchVitalHistory('hr');
        if (!active) return;
        setHrHistory24h(Array.isArray(hrRes?.points) ? hrRes.points : []);
      } catch {
        // Giữ dữ liệu hiện có nếu lỗi mạng tạm thời
      }
    };
    void loadHistory();
    const timer = setInterval(() => void loadHistory(), 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const samples24h = useMemo(() => {
    const map = new Map<number, MinuteSample>();

    for (const p of hrHistory24h) {
      if (p && typeof p.t === 'number' && typeof p.v === 'number' && p.v > 0) {
        map.set(p.t, { t: p.t, bpm: p.v, spo2: 0 });
      }
    }

    for (const p of persistedSamples) {
      if (p.bpm > 0) {
        map.set(p.t, { t: p.t, bpm: p.bpm, spo2: p.spo2 ?? 0 });
      }
    }

    const sorted = Array.from(map.values()).sort((a, b) => a.t - b.t);
    if (sorted.length === 0) return [];
    const endT = Math.max(sorted[sorted.length - 1].t, lastAnchorRef.current);
    return sorted.filter(s => s.t >= endT - TWENTY_FOUR_HOURS_MS);
  }, [hrHistory24h, persistedSamples, lastAnchorRef]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
        <Text style={{ color: C.sub, fontSize: 13 }}>
          {error
            ? error
            : d?.online
              ? d?.fingerOn
                ? 'Đang nhận tín hiệu cảm biến MAX30102'
                : 'Đang giữ lịch sử — chưa đặt tay lên cảm biến'
              : 'Đồng hồ ngoại tuyến — hiển thị dữ liệu đã lưu'}
        </Text>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <MetricCard
            icon="pulse"
            title="Nhịp tim"
            unit="bpm"
            m={d?.heartRate}
            color={C.red}
            measuring={isMeasuring}
            badgeLabel={hrMeasuring ? `Đang đo chỉ số (${secondsLeft}s)` : undefined}
            badgeStatus={hrMeasuring ? 'NORMAL' : undefined}
          />
          <MetricCard
            icon="water-outline"
            title="SpO₂"
            unit="%"
            m={d?.spo2}
            color={C.green}
            measuring={spo2Measuring}
            badgeLabel={spo2Measuring ? 'Giữ tay ổn định' : undefined}
            badgeStatus={spo2Measuring ? 'NORMAL' : undefined}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <FallCard d={d} />
          <AccelCard d={d} />
        </View>

        <HrChartCard
          title="Biểu đồ nhịp tim 1 phút gần nhất"
          samples={samples1m}
          color={C.red}
          showSeconds
        />

        <HrChartCard
          title="Biểu đồ nhịp tim 24h qua"
          samples={samples24h}
          color={C.red}
          hourTicks={DAY_HOUR_TICKS}
          mapByTimeOfDay
        />

        <Filter24hCard
          samples24h={samples24h}
          startHour={startHour}
          endHour={endHour}
          onChangeStartHour={setStartHour}
          onChangeEndHour={setEndHour}
        />
      </ScrollView>
    </View>
  );
}