import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { C } from './vitalsTheme';
import type { Point } from '../api/common/watch';

const W = 300, H = 170, PL = 30, PR = 6, PT = 8, PB = 8;
const MIN = 40, MAX = 140;

export default function HeartChart({ points, normal = [60, 100] }:
  { points: Point[]; normal?: [number, number] }) {
  const now = Date.now(), start = now - 24 * 3600_000;
  const x = (t: number) => PL + ((t - start) / (now - start)) * (W - PL - PR);
  const y = (v: number) => PT + (1 - (Math.min(Math.max(v, MIN), MAX) - MIN) / (MAX - MIN)) * (H - PT - PB);

  const peak = points.reduce<Point | null>((p, c) => (!p || c.v > p.v ? c : p), null);
  const abnormalPeak = peak && (peak.v > normal[1] + 20) ? peak : null;

  return (
    <View>
      <Svg width="100%" height={H + 18} viewBox={`0 0 ${W} ${H + 18}`}>
        <Rect x={PL} y={y(normal[1])} width={W - PL - PR} height={y(normal[0]) - y(normal[1])}
          fill={C.greenSoft} opacity={0.9} />
        {[140, 100, 60].map(v => (
          <Line key={v} x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke={C.line} strokeDasharray="3 3" />
        ))}
        {[140, 100, 60].map(v => (
          <SvgText key={'t' + v} x={0} y={y(v) + 4} fontSize={10} fill={C.sub}>{v}</SvgText>
        ))}
        {points.length > 1 && (
          <Polyline fill="none" stroke={C.blue} strokeWidth={2.5} strokeLinejoin="round"
            points={points.map(p => `${x(p.t)},${y(p.v)}`).join(' ')} />
        )}
        {abnormalPeak && (
          <Circle cx={x(abnormalPeak.t)} cy={y(abnormalPeak.v)} r={5} fill="#fff" stroke={C.red} strokeWidth={2.5} />
        )}
        <SvgText x={PL} y={H + 12} fontSize={10} fill={C.sub}>24h trước</SvgText>
        <SvgText x={W - PR} y={H + 12} fontSize={10} fill={C.sub} textAnchor="end">Bây giờ</SvgText>
      </Svg>
      {points.length < 2 && (
        <Text style={{ color: C.sub, textAlign: 'center', marginTop: 4 }}>
          Đang thu thập dữ liệu… (mỗi 30 giây có 1 điểm)
        </Text>
      )}
    </View>
  );
}