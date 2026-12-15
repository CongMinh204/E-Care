// Trend line with Y-axis scale, X-axis gridlines, and real-time X mapping

import { useState } from 'react';
import { LayoutChangeEvent, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { C } from './vitalsTheme';

const DEFAULT_HR_TICKS = [140, 120, 100, 80, 60, 40];

export type XAxisTick = {
  label: string;
  /** Vị trí chuẩn hóa trong [0..1] trên trục ngang (nếu không truyền sẽ chia đều theo index) */
  ratio?: number;
};

type SparklineProps = {
  data: number[];
  /** Tọa độ ngang chuẩn hóa trong [0..1] cho từng phần tử của `data` (nếu có sẽ ưu tiên dùng thay vì chia đều theo index) */
  xRatios?: number[];
  color: string;
  w?: number;
  h?: number;
  height?: number;
  ticks?: number[];
  showScale?: boolean;
  hourTicks?: XAxisTick[];
  startLabel?: string;
  endLabel?: string;
  highlightExtremes?: boolean;
};

export default function Sparkline({
  data,
  xRatios,
  color,
  w,
  h = 36,
  height,
  ticks = DEFAULT_HR_TICKS,
  showScale = false,
  hourTicks,
  startLabel,
  endLabel,
  highlightExtremes = false,
}: SparklineProps) {
  const [measuredWidth, setMeasuredWidth] = useState<number>(w ?? 260);

  const chartHeight = height ?? h;
  const labelColWidth = showScale ? 34 : 0;
  const effectiveWidth = w ?? measuredWidth;
  const plotWidth = Math.max(effectiveWidth - labelColWidth, 20);

  const handleLayout = (e: LayoutChangeEvent) => {
    if (w !== undefined) return;
    const nextWidth = Math.floor(e.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== measuredWidth) {
      setMeasuredWidth(nextWidth);
    }
  };

  const axisTicks = (() => {
    if (!showScale) return ticks;
    if (data.length === 0) return ticks;
    const minVal = Math.min(...data);
    const maxVal = Math.max(...data);
    const list = [...ticks];
    const topTick = Math.max(...list);
    const botTick = Math.min(...list);
    if (maxVal > topTick) {
      for (let v = topTick + 20; v <= Math.ceil(maxVal / 20) * 20; v += 20) {
        list.unshift(v);
      }
    }
    if (minVal < botTick) {
      for (let v = botTick - 20; v >= Math.max(0, Math.floor(minVal / 20) * 20); v -= 20) {
        list.push(v);
      }
    }
    return Array.from(new Set(list)).sort((a, b) => b - a);
  })();

  const min = showScale
    ? axisTicks[axisTicks.length - 1]
    : data.length > 0
      ? Math.min(...data)
      : 0;
  const max = showScale
    ? axisTicks[0]
    : data.length > 0
      ? Math.max(...data)
      : 1;
  const span = max - min || 1;
  const padY = showScale ? 8 : 4;
  const usableHeight = Math.max(chartHeight - padY * 2, 1);

  const yForValue = (v: number) =>
    chartHeight - padY - ((v - min) / span) * usableHeight;

  const xForIndex = (i: number, total: number) => {
    if (xRatios && xRatios.length === total) {
      const clamped = Math.max(0, Math.min(1, xRatios[i]));
      return clamped * plotWidth;
    }
    return total <= 1 ? plotWidth / 2 : (i / (total - 1)) * plotWidth;
  };

  const getTickRatio = (ht: XAxisTick, idx: number, total: number) => {
    if (typeof ht.ratio === 'number') {
      return Math.max(0, Math.min(1, ht.ratio));
    }
    return total <= 1 ? 0 : idx / (total - 1);
  };

  let maxIdx = 0;
  let minIdx = 0;
  if (data.length > 0) {
    for (let i = 1; i < data.length; i++) {
      if (data[i] > data[maxIdx]) maxIdx = i;
      if (data[i] < data[minIdx]) minIdx = i;
    }
  }

  const pts =
    data.length >= 2
      ? data
          .map((v, i) => `${xForIndex(i, data.length).toFixed(1)},${yForValue(v).toFixed(1)}`)
          .join(' ')
      : '';

  const hasHourTicks = Array.isArray(hourTicks) && hourTicks.length > 0;

  return (
    <View onLayout={handleLayout} style={{ width: w ?? '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: chartHeight }}>
        {showScale && (
          <View style={{ width: labelColWidth, height: chartHeight, position: 'relative' }}>
            {axisTicks.map(t => (
              <Text
                key={t}
                style={{
                  position: 'absolute',
                  top: yForValue(t) - 6,
                  right: 6,
                  fontSize: 10,
                  fontWeight: '600',
                  color: C.sub,
                }}
              >
                {t}
              </Text>
            ))}
          </View>
        )}

        <View style={{ flex: 1, height: chartHeight }}>
          <Svg width={plotWidth} height={chartHeight}>
            {showScale &&
              axisTicks.map(t => {
                const y = yForValue(t);
                return (
                  <Line
                    key={`y-${t}`}
                    x1={0}
                    y1={y}
                    x2={plotWidth}
                    y2={y}
                    stroke={C.line}
                    strokeWidth={1}
                    strokeDasharray="3,3"
                  />
                );
              })}

            {hasHourTicks &&
              hourTicks!.map((ht, idx) => {
                const ratio = getTickRatio(ht, idx, hourTicks!.length);
                const x = ratio * plotWidth;
                return (
                  <Line
                    key={`x-${ht.label}-${idx}`}
                    x1={x}
                    y1={padY}
                    x2={x}
                    y2={chartHeight - padY}
                    stroke={C.line}
                    strokeWidth={1}
                    strokeDasharray="2,4"
                  />
                );
              })}

            {data.length >= 2 && (
              <Polyline
                points={pts}
                fill="none"
                stroke={color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {data.length === 1 && (
              <Circle
                cx={xForIndex(0, 1)}
                cy={yForValue(data[0])}
                r={4.5}
                fill={color}
                stroke="#fff"
                strokeWidth={1.5}
              />
            )}

            {highlightExtremes && data.length >= 2 && (
              <>
                <Circle
                  cx={xForIndex(maxIdx, data.length)}
                  cy={yForValue(data[maxIdx])}
                  r={4.5}
                  fill={C.red}
                  stroke="#fff"
                  strokeWidth={1.5}
                />
                <Circle
                  cx={xForIndex(minIdx, data.length)}
                  cy={yForValue(data[minIdx])}
                  r={4.5}
                  fill={C.blue}
                  stroke="#fff"
                  strokeWidth={1.5}
                />
              </>
            )}
          </Svg>
        </View>
      </View>

      {hasHourTicks ? (
        <View
          style={{
            marginLeft: labelColWidth,
            width: plotWidth,
            height: 16,
            position: 'relative',
            marginTop: 4,
          }}
        >
          {hourTicks!.map((ht, idx) => {
            const ratio = getTickRatio(ht, idx, hourTicks!.length);
            const x = ratio * plotWidth;
            return (
              <Text
                key={`lbl-${ht.label}-${idx}`}
                style={{
                  position: 'absolute',
                  left: x - 12,
                  width: 24,
                  textAlign: 'center',
                  fontSize: 9,
                  fontWeight: '600',
                  color: C.sub,
                }}
              >
                {ht.label}
              </Text>
            );
          })}
        </View>
      ) : (
        (startLabel || endLabel) && (
          <View
            style={{
              marginLeft: labelColWidth,
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginTop: 6,
            }}
          >
            <Text style={{ fontSize: 10, color: C.sub }}>{startLabel ?? ''}</Text>
            <Text style={{ fontSize: 10, color: C.sub }}>{endLabel ?? ''}</Text>
          </View>
        )
      )}
    </View>
  );
}