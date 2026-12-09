// Small trend line of the last readings

import Svg, { Polyline } from 'react-native-svg';

export default function Sparkline({ data, color, w = 130, h = 36 }:
  { data: number[]; color: string; w?: number; h?: number }) {
  if (data.length < 2) return <Svg width={w} height={h} />;
  const min = Math.min(...data), max = Math.max(...data), span = max - min || 1;
  const pts = data.map((v, i) =>
    `${(i / (data.length - 1)) * w},${h - 3 - ((v - min) / span) * (h - 6)}`).join(' ');
  return (
    <Svg width={w} height={h}>
      <Polyline points={pts} fill="none" stroke={color} strokeWidth={2.5}
        strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}