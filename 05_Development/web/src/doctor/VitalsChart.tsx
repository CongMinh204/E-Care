import { hourLabel } from './doctorFormat';

export type ChartPoint = { t: number; v: number };

type Props = {
  points: ChartPoint[];
  from: number; // ms, start of the time axis
  to: number; // ms, end of the time axis
  yMin: number;
  yMax: number;
  yTicks: number[];
  band: [number, number]; // normal range
  mark: ChartPoint | null; // abnormal point (red dot)
  label: string;
};

const W = 800, H = 270, PL = 42, PR = 14, PT = 14, PB = 30;

export default function VitalsChart({ points, from, to, yMin, yMax, yTicks, band, mark, label }: Props) {
  const x = (t: number) => PL + ((t - from) / (to - from)) * (W - PL - PR);
  const y = (v: number) => {
    const c = Math.min(Math.max(v, yMin), yMax);
    return PT + (1 - (c - yMin) / (yMax - yMin)) * (H - PT - PB);
  };
  const xTicks = Array.from({ length: 7 }, (_, i) => from + ((to - from) / 6) * i);
  const line = points.map(p => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');

  return (
    <svg className="dr-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <rect x={PL} y={y(band[1])} width={W - PL - PR} height={y(band[0]) - y(band[1])} fill="#ddf3e8" />
      {yTicks.map(v => (
        <g key={v}>
          <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke="#e3e8f0" strokeDasharray="4 4" />
          <text x={PL - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#5b6b84">{v}</text>
        </g>
      ))}
      {xTicks.map(t => (
        <text key={t} x={x(t)} y={H - 8} textAnchor="middle" fontSize="12" fill="#5b6b84">{hourLabel(t)}</text>
      ))}
      {points.length > 1 && (
        <polyline points={line} fill="none" stroke="#1f5fd6" strokeWidth="3"
          strokeLinejoin="round" strokeLinecap="round" />
      )}
      {mark && (
        <circle cx={x(mark.t)} cy={y(mark.v)} r="7" fill="#fff" stroke="#c0392b" strokeWidth="3" />
      )}
    </svg>
  );
}
