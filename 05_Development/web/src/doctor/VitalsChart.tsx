export type ChartPoint = { t: number; v: number };

type Props = {
  points: ChartPoint[];
  from?: number;
  to?: number;
  yMin: number;
  yMax: number;
  yTicks: number[];
  minPoint?: ChartPoint | null;
  maxPoint?: ChartPoint | null;
  label: string;
};

const W = 820;
const H = 260;
const PL = 42;
const PR = 14;
const PT = 14;
const PB = 28;

const HOURS_0_24 = [
  '00h', '02h', '04h', '06h', '08h', '10h',
  '12h', '14h', '16h', '18h', '20h', '22h', '24h',
];

function hourOfDay(t: number): number {
  const d = new Date(t);
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

export default function VitalsChart({
  points,
  yMin,
  yMax,
  yTicks,
  minPoint,
  maxPoint,
  label,
}: Props) {
  const plotW = W - PL - PR;
  const plotH = H - PT - PB;

  const xByHour = (h: number) => {
    const clamped = Math.min(24, Math.max(0, h));
    return PL + (clamped / 24) * plotW;
  };

  const yByVal = (v: number) => {
    const clamped = Math.min(yMax, Math.max(yMin, v));
    return PT + (1 - (clamped - yMin) / (yMax - yMin || 1)) * plotH;
  };

  const resolvedMin =
    minPoint !== undefined
      ? minPoint
      : points.length
        ? points.reduce((best, cur) => (cur.v < best.v ? cur : best), points[0])
        : null;

  const resolvedMax =
    maxPoint !== undefined
      ? maxPoint
      : points.length
        ? points.reduce((best, cur) => (cur.v > best.v ? cur : best), points[0])
        : null;

  const line = points
    .map((p) => `${xByHour(hourOfDay(p.t)).toFixed(1)},${yByVal(p.v).toFixed(1)}`)
    .join(' ');

  return (
    <svg
      className="dr-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      style={{ width: '100%', height: 'auto', display: 'block' }}
    >
      {yTicks.map((v) => {
        const yPos = yByVal(v);
        return (
          <g key={v}>
            <line
              x1={PL}
              x2={W - PR}
              y1={yPos}
              y2={yPos}
              stroke="#e5e7eb"
              strokeDasharray="3 3"
            />
            <text
              x={PL - 10}
              y={yPos + 4}
              textAnchor="end"
              fontSize="12"
              fill="#64748b"
            >
              {v}
            </text>
          </g>
        );
      })}

      {HOURS_0_24.map((hLabel, idx) => {
        const xPos = xByHour(idx * 2);
        return (
          <g key={hLabel}>
            <line
              x1={xPos}
              x2={xPos}
              y1={PT}
              y2={PT + plotH}
              stroke="#f1f5f9"
              strokeDasharray="3 3"
            />
            <text
              x={xPos}
              y={H - 8}
              textAnchor="middle"
              fontSize="11"
              fill="#64748b"
            >
              {hLabel}
            </text>
          </g>
        );
      })}

      {points.length > 1 && (
        <polyline
          points={line}
          fill="none"
          stroke="#dc2626"
          strokeWidth="2.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}

      {resolvedMin && (
        <circle
          cx={xByHour(hourOfDay(resolvedMin.t))}
          cy={yByVal(resolvedMin.v)}
          r="5"
          fill="#2563eb"
        />
      )}

      {resolvedMax && (
        <circle
          cx={xByHour(hourOfDay(resolvedMax.t))}
          cy={yByVal(resolvedMax.v)}
          r="5"
          fill="#dc2626"
        />
      )}
    </svg>
  );
}