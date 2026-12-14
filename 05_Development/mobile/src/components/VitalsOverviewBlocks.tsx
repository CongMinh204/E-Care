import { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Dashboard, Metric, MinuteSample } from '../api/common/watch';
import { getHrStats } from './useRecentHeartRate';
import { C } from './vitalsTheme';
import { Card } from './Card';
import Badge from './Badge';

const PURPLE = '#6B4FC8';
export const MAX_HISTORY_ITEMS = 30;
const PREVIEW_LIMIT = 5;

const formatHistoryTime = (t: number | string) => {
  const d = new Date(t);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const time = d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${dd}/${mm} ${time}`;
};

export function MetricCard({
  icon,
  title,
  unit,
  m,
  color,
  measuring,
  badgeLabel,
  badgeStatus,
}: {
  icon: any;
  title: string;
  unit: string;
  m?: Metric;
  color: string;
  measuring: boolean;
  badgeLabel?: string;
  badgeStatus?: any;
}) {
  const has = !!m && m.value > 0;
  const resolvedLabel = has
    ? undefined
    : (badgeLabel ?? (measuring ? 'Đang đo chỉ số' : 'Chưa có dữ liệu'));
  const resolvedStatus = has
    ? (m?.status ?? 'NONE')
    : (badgeStatus ?? 'NONE');

  return (
    <Card style={{ flex: 1, padding: 14, borderRadius: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={icon} size={17} color={color} />
        <Text style={{ color: C.sub, fontWeight: '600', fontSize: 13.5 }}>
          {title}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 6 }}>
        <Text style={{ fontSize: 28, fontWeight: '800', color: C.text }}>
          {has ? m!.value : '--'}
        </Text>
        <Text
          style={{ color: C.sub, marginBottom: 4, marginLeft: 5, fontSize: 13 }}
        >
          {unit}
        </Text>
      </View>
      <View style={{ marginTop: 8 }}>
        <Badge status={resolvedStatus} label={resolvedLabel} />
      </View>
    </Card>
  );
}

export function FallCard({ d }: { d?: Dashboard | null }) {
  const online = !!d?.online;
  const status = !online
    ? 'NONE'
    : d!.fall || d!.sos
      ? 'CRITICAL'
      : d!.help
        ? 'WARNING'
        : 'NORMAL';
  const label = !online
    ? 'Chưa có dữ liệu'
    : d!.fall
      ? 'Phát hiện té ngã'
      : d!.sos
        ? 'Đang SOS'
        : d!.help
          ? 'Cần hỗ trợ'
          : 'An toàn';
  const big = !online ? '--' : d!.fall ? 'Đã ngã!' : d!.sos ? 'SOS' : 'Ổn định';
  const color =
    status === 'CRITICAL' ? C.red : status === 'WARNING' ? C.amber : C.green;

  return (
    <Card style={{ flex: 1, padding: 14, borderRadius: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="warning-outline" size={17} color={color} />
        <Text style={{ color: C.sub, fontWeight: '600', fontSize: 13.5 }}>
          Té ngã
        </Text>
      </View>
      <Text
        style={{ fontSize: 24, fontWeight: '800', color: C.text, marginTop: 6 }}
      >
        {big}
      </Text>
      <View style={{ marginTop: 8 }}>
        <Badge status={status} label={label} />
      </View>
    </Card>
  );
}

export function AccelCard({ d }: { d?: Dashboard | null }) {
  const has = !!d?.online;
  return (
    <Card style={{ flex: 1, padding: 14, borderRadius: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="speedometer-outline" size={17} color={PURPLE} />
        <Text style={{ color: C.sub, fontWeight: '600', fontSize: 13.5 }}>
          Gia tốc
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 6 }}>
        <Text style={{ fontSize: 28, fontWeight: '800', color: C.text }}>
          {has ? d!.accel.g.toFixed(2) : '--'}
        </Text>
        <Text
          style={{ color: C.sub, marginBottom: 4, marginLeft: 5, fontSize: 13 }}
        >
          g
        </Text>
      </View>
      <View style={{ marginTop: 8 }}>
        <Badge
          status={has ? 'NORMAL' : 'NONE'}
          label={has ? `Đỉnh ${d!.accel.max.toFixed(1)} g` : 'Chưa có dữ liệu'}
        />
      </View>
    </Card>
  );
}

export function RecentHeartRateSection({ samples }: { samples: MinuteSample[] }) {
  const [expanded, setExpanded] = useState(false);

  const cappedSamples = useMemo(
    () => samples.slice(-MAX_HISTORY_ITEMS),
    [samples],
  );

  const { min: minHr, max: maxHr, avg: avgHr } = useMemo(
    () => getHrStats(cappedSamples.map((s) => s.bpm)),
    [cappedSamples],
  );

  const allReversed = useMemo(
    () => [...cappedSamples].reverse(),
    [cappedSamples],
  );
  const visibleRows = expanded
    ? allReversed
    : allReversed.slice(0, PREVIEW_LIMIT);
  const hasMore = allReversed.length > PREVIEW_LIMIT;

  return (
    <Card style={{ padding: 14, borderRadius: 16 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="pulse" size={18} color={C.red} />
          <Text style={{ fontSize: 16, fontWeight: '800', color: C.text }}>
            Nhịp tim 1 phút gần nhất
          </Text>
        </View>
        <Text style={{ color: C.sub, fontSize: 12.5, fontWeight: '600' }}>
          {cappedSamples.length}/{MAX_HISTORY_ITEMS}
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 10,
          marginBottom: 10,
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: '700', color: C.text }}>
          Thấp nhất:{' '}
          <Text style={{ color: C.blue, fontWeight: '800' }}>
            {minHr !== null ? `${minHr} bpm` : '--'}
          </Text>
        </Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: C.text }}>
          Cao nhất:{' '}
          <Text style={{ color: C.red, fontWeight: '800' }}>
            {maxHr !== null ? `${maxHr} bpm` : '--'}
          </Text>
        </Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: C.text }}>
          Trung bình:{' '}
          <Text style={{ color: C.text, fontWeight: '800' }}>
            {avgHr !== null ? `${avgHr} bpm` : '--'}
          </Text>
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          backgroundColor: C.bg,
          paddingVertical: 8,
          paddingHorizontal: 10,
          borderRadius: 8,
        }}
      >
        <Text
          style={{ flex: 1.4, color: C.sub, fontWeight: '700', fontSize: 11.5 }}
        >
          THỜI ĐIỂM
        </Text>
        <Text
          style={{ flex: 1, color: C.sub, fontWeight: '700', fontSize: 11.5 }}
        >
          NHỊP TIM
        </Text>
        <Text
          style={{
            flex: 0.8,
            color: C.sub,
            fontWeight: '700',
            fontSize: 11.5,
            textAlign: 'right',
          }}
        >
          SPO₂
        </Text>
      </View>

      {visibleRows.length === 0 ? (
        <Text style={{ color: C.sub, fontSize: 13, paddingVertical: 10 }}>
          Chưa có lịch sử đo nào được ghi nhận.
        </Text>
      ) : (
        visibleRows.map((item, idx) => {
          const hrWarn = item.bpm > 120 || item.bpm < 50;
          const spo2Warn = item.spo2 > 0 && item.spo2 < 90;
          return (
            <View
              key={`${item.t}-${idx}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 10,
                paddingHorizontal: 10,
                borderTopWidth: idx === 0 ? 0 : 1,
                borderColor: C.line,
              }}
            >
              <Text style={{ flex: 1.4, color: C.text, fontSize: 13.5 }}>
                {formatHistoryTime(item.t)}
              </Text>
              <Text
                style={{
                  flex: 1,
                  color: hrWarn ? C.red : C.text,
                  fontWeight: '800',
                  fontSize: 13.5,
                }}
              >
                {item.bpm} bpm
              </Text>
              <Text
                style={{
                  flex: 0.8,
                  color: spo2Warn ? C.red : C.text,
                  fontWeight: item.spo2 > 0 ? '700' : '400',
                  fontSize: 13.5,
                  textAlign: 'right',
                }}
              >
                {item.spo2 > 0 ? `${item.spo2} %` : '--'}
              </Text>
            </View>
          );
        })
      )}

      {hasMore && (
        <TouchableOpacity
          onPress={() => setExpanded((prev) => !prev)}
          activeOpacity={0.75}
          style={{
            marginTop: 8,
            paddingTop: 10,
            paddingBottom: 2,
            alignItems: 'center',
            borderTopWidth: 1,
            borderColor: C.line,
          }}
        >
          <Text style={{ color: C.blue, fontWeight: '700', fontSize: 13.5 }}>
            {expanded
              ? 'Thu gọn'
              : `Xem thêm (${allReversed.length - PREVIEW_LIMIT} bản ghi)`}
          </Text>
        </TouchableOpacity>
      )}
    </Card>
  );
}