import { errorMessage, useI18n } from '../i18n/context';
import { useEffect, useMemo, useState } from 'react';
import type { DoctorPatient, VitalReading } from '../api/doctor/doctorApi';
import { doctorApi } from '../api/doctor/doctorApi';
import type { PatientTabKey } from './doctorFormat';
import { PatientHeader, PatientTabs } from './DoctorUi';
import VitalsChart from './VitalsChart';

const RECENT_LIMIT = 8;

const HR_CFG = {
  label: 'nhịp tim',
  unit: 'bpm',
  min: 40,
  max: 140,
  ticks: [140, 120, 100, 80, 60, 40],
};

type Props = {
  patientId: string;
  onHandleAlert?: () => void;
  onTabChange?: (key: PatientTabKey) => void;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const fmt1mTime = (t: number) => {
  const d = new Date(t);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
};

const readStoredRecent8 = (storageKey: string): VitalReading[] => {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is VitalReading =>
          item &&
          typeof item.t === 'number' &&
          typeof item.hr === 'number' &&
          typeof item.spo2 === 'number',
      )
      .sort((a, b) => b.t - a.t)
      .slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
};

const stepBtnStyle = {
  width: 24,
  height: 24,
  minHeight: 24,
  padding: 0,
  borderRadius: 7,
  fontSize: 13,
  fontWeight: 700,
  lineHeight: 1,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
} as const;

export default function VitalsChartPage({
  patientId,
  onHandleAlert,
  onTabChange,
}: Props) {
  const { t } = useI18n();
  const storageKey8 = `ecare_recent_8_${patientId || 'default'}`;

  const [patient, setPatient] = useState<DoctorPatient | null>(null);
  const [readings, setReadings] = useState<VitalReading[]>([]);
  const [fromHour, setFromHour] = useState<number>(21);
  const [toHour, setToHour] = useState<number>(24);
  const [persisted8, setPersisted8] = useState<VitalReading[]>(() =>
    readStoredRecent8(storageKey8),
  );
  const [error, setError] = useState<string | null>(null);
  const [patientError, setPatientError] = useState<string | null>(null);

  useEffect(() => {
    setPersisted8(readStoredRecent8(storageKey8));
  }, [storageKey8]);

  useEffect(() => {
    let alive = true;
    doctorApi
      .getPatient(patientId)
      .then((p) => {
        if (alive) setPatient(p);
      })
      .catch((e) => {
        if (alive) setPatientError(errorMessage(t, e));
      });
    return () => {
      alive = false;
    };
  }, [patientId, t]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await doctorApi.listVitals(patientId);
        if (!alive) return;
        setReadings(r);
        setError(null);
      } catch (e) {
        if (alive) setError(errorMessage(t, e));
      }
    };
    void load();
    const timer = setInterval(load, 10_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [patientId, t]);

  useEffect(() => {
    if (!readings.length) return;
    setPersisted8((prev) => {
      const mergedByTime = new Map<number, VitalReading>();
      for (const item of [...prev, ...readings]) {
        const existing = mergedByTime.get(item.t);
        if (!existing || item.t >= existing.t) {
          mergedByTime.set(item.t, item);
        }
      }
      const top8Desc = Array.from(mergedByTime.values())
        .sort((a, b) => b.t - a.t)
        .slice(0, RECENT_LIMIT);
      try {
        localStorage.setItem(storageKey8, JSON.stringify(top8Desc));
      } catch {
        // Bỏ qua lỗi bộ nhớ trình duyệt
      }
      return top8Desc;
    });
  }, [readings, storageKey8]);

  const readings24h = useMemo(() => {
    const cutoff = Date.now() - 24 * 3600_000;
    return [...readings]
      .filter((r) => r.t >= cutoff)
      .sort((a, b) => a.t - b.t);
  }, [readings]);

  const filteredReadings = useMemo(() => {
    const startH = Math.min(fromHour, toHour);
    const endH = Math.max(fromHour, toHour);
    return readings24h.filter((r) => {
      const d = new Date(r.t);
      const h = d.getHours() + d.getMinutes() / 60;
      return h >= startH && h <= endH;
    });
  }, [readings24h, fromHour, toHour]);

  const filterPoints = useMemo(
    () =>
      filteredReadings.map((r) => ({
        t: r.t,
        v: r.hr,
      })),
    [filteredReadings],
  );

  const chartPoints = useMemo(
    () =>
      readings24h.map((r) => ({
        t: r.t,
        v: r.hr,
      })),
    [readings24h],
  );

  const filterSummary = useMemo(() => {
    if (!filterPoints.length) {
      return {
        min: null as number | null,
        max: null as number | null,
        avg: null as number | null,
      };
    }
    const vals = filterPoints.map((p) => p.v);
    return {
      min: Math.min(...vals),
      max: Math.max(...vals),
      avg: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
    };
  }, [filterPoints]);

  const chartSummary = useMemo(() => {
    if (!chartPoints.length) {
      return {
        min: null as number | null,
        max: null as number | null,
        avg: null as number | null,
        minPoint: null as { t: number; v: number } | null,
        maxPoint: null as { t: number; v: number } | null,
      };
    }
    const vals = chartPoints.map((p) => p.v);
    const minPoint = chartPoints.reduce(
      (best, cur) => (cur.v < best.v ? cur : best),
      chartPoints[0],
    );
    const maxPoint = chartPoints.reduce(
      (best, cur) => (cur.v > best.v ? cur : best),
      chartPoints[0],
    );
    return {
      min: Math.min(...vals),
      max: Math.max(...vals),
      avg: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
      minPoint,
      maxPoint,
    };
  }, [chartPoints]);

  const visibleRecentRows = useMemo(
    () => [...persisted8].sort((a, b) => b.t - a.t).slice(0, RECENT_LIMIT),
    [persisted8],
  );

  const recentSummary = useMemo(() => {
    if (!visibleRecentRows.length) {
      return {
        min: null as number | null,
        max: null as number | null,
        avg: null as number | null,
      };
    }
    const hrs = visibleRecentRows.map((r) => r.hr);
    return {
      min: Math.min(...hrs),
      max: Math.max(...hrs),
      avg: Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length),
    };
  }, [visibleRecentRows]);

  const stepFrom = (delta: number) => {
    setFromHour((prev) => Math.min(24, Math.max(0, prev + delta)));
  };

  const stepTo = (delta: number) => {
    setToHour((prev) => Math.min(24, Math.max(0, prev + delta)));
  };

  const fmtHour = (h: number) => `${pad2(h)}h`;

  return (
    <div className="dr-page">
      {patient && (
        <PatientHeader patient={patient} onHandleAlert={onHandleAlert} />
      )}
      <PatientTabs active="vitals" onChange={onTabChange} />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: 14,
          marginBottom: 14,
          alignItems: 'stretch',
        }}
      >
        <div
          className="dr-card dr-section"
          style={{
            gridColumn: 'span 4',
            padding: '14px 16px',
            marginBottom: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 6,
              }}
            >
              <span style={{ color: '#0f172a', fontWeight: 800, fontSize: 16 }}>
                Nhịp tim lần đo gần nhất
              </span>
              <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
                {visibleRecentRows.length}/{RECENT_LIMIT}
              </span>
            </div>

            <div
              style={{
                fontSize: 13.5,
                fontWeight: 700,
                color: '#0f172a',
                marginBottom: 10,
              }}
            >
              Thấp nhất:{' '}
              <span style={{ color: '#2563eb' }}>
                {recentSummary.min !== null ? `${recentSummary.min} bpm` : '-- bpm'}
              </span>{' '}
              Cao nhất:{' '}
              <span style={{ color: '#dc2626' }}>
                {recentSummary.max !== null ? `${recentSummary.max} bpm` : '-- bpm'}
              </span>{' '}
              Trung bình:{' '}
              <span>
                {recentSummary.avg !== null ? `${recentSummary.avg} bpm` : '-- bpm'}
              </span>
            </div>

            <div className="dr-table-wrap">
              <table className="dr-table">
                <thead>
                  <tr>
                    <th>THỜI ĐIỂM</th>
                    <th>NHỊP TIM</th>
                    <th style={{ textAlign: 'right' }}>SPO₂</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRecentRows.map((r) => (
                    <tr key={r.t}>
                      <td>{fmt1mTime(r.t)}</td>
                      <td
                        style={{ fontWeight: 700 }}
                        className={
                          r.hr > 100 || r.hr < 60 ? 'dr-bad' : undefined
                        }
                      >
                        {r.hr} bpm
                      </td>
                      <td
                        style={{ textAlign: 'right', fontWeight: 700 }}
                        className={r.spo2 < 94 ? 'dr-bad' : undefined}
                      >
                        {r.spo2} %
                      </td>
                    </tr>
                  ))}
                  {visibleRecentRows.length === 0 && (
                    <tr>
                      <td colSpan={3} className="dr-empty">
                        Chưa có lần đo nào.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div
          style={{
            gridColumn: 'span 8',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            minWidth: 0,
          }}
        >
          <div
            className="dr-card dr-section"
            style={{
              padding: '9px 14px',
              marginBottom: 0,
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'nowrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              overflowX: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <strong style={{ fontSize: 13.5, color: '#0f172a' }}>
                Bộ lọc 24h qua
              </strong>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                ({filterPoints.length} điểm)
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#f1f5f9',
                  padding: '3px 7px',
                  borderRadius: 8,
                }}
              >
                <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                  Từ giờ
                </span>
                <button
                  type="button"
                  className="dr-btn"
                  style={stepBtnStyle}
                  onClick={() => stepFrom(-1)}
                >
                  -
                </button>
                <strong style={{ fontSize: 13, minWidth: 26, textAlign: 'center' }}>
                  {fmtHour(fromHour)}
                </strong>
                <button
                  type="button"
                  className="dr-btn"
                  style={stepBtnStyle}
                  onClick={() => stepFrom(1)}
                >
                  +
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#f1f5f9',
                  padding: '3px 7px',
                  borderRadius: 8,
                }}
              >
                <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                  Đến giờ
                </span>
                <button
                  type="button"
                  className="dr-btn"
                  style={stepBtnStyle}
                  onClick={() => stepTo(-1)}
                >
                  -
                </button>
                <strong style={{ fontSize: 13, minWidth: 26, textAlign: 'center' }}>
                  {fmtHour(toHour)}
                </strong>
                <button
                  type="button"
                  className="dr-btn"
                  style={stepBtnStyle}
                  onClick={() => stepTo(1)}
                >
                  +
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 12.5,
                fontWeight: 700,
                color: '#0f172a',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <span>
                Thấp nhất:{' '}
                <span style={{ color: '#2563eb' }}>
                  {filterSummary.min !== null
                    ? `${filterSummary.min} ${HR_CFG.unit}`
                    : `-- ${HR_CFG.unit}`}
                </span>
              </span>
              <span>
                Cao nhất:{' '}
                <span style={{ color: '#dc2626' }}>
                  {filterSummary.max !== null
                    ? `${filterSummary.max} ${HR_CFG.unit}`
                    : `-- ${HR_CFG.unit}`}
                </span>
              </span>
              <span>
                Trung bình:{' '}
                <span>
                  {filterSummary.avg !== null
                    ? `${filterSummary.avg} ${HR_CFG.unit}`
                    : `-- ${HR_CFG.unit}`}
                </span>
              </span>
            </div>
          </div>

          <div
            className="dr-card dr-section"
            style={{
              marginBottom: 0,
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 6,
                }}
              >
                <h3 style={{ margin: 0 }}>Biểu đồ {HR_CFG.label} 24h qua</h3>
                <span style={{ fontSize: 13, color: '#64748b' }}>
                  {chartPoints.length} mẫu
                </span>
              </div>

              <div
                style={{
                  fontSize: 14.5,
                  fontWeight: 700,
                  color: '#0f172a',
                  marginBottom: 12,
                }}
              >
                Thấp nhất:{' '}
                <span style={{ color: '#2563eb' }}>
                  {chartSummary.min !== null
                    ? `${chartSummary.min} ${HR_CFG.unit}`
                    : `-- ${HR_CFG.unit}`}
                </span>{' '}
                Cao nhất:{' '}
                <span style={{ color: '#dc2626' }}>
                  {chartSummary.max !== null
                    ? `${chartSummary.max} ${HR_CFG.unit}`
                    : `-- ${HR_CFG.unit}`}
                </span>{' '}
                Trung bình:{' '}
                <span>
                  {chartSummary.avg !== null
                    ? `${chartSummary.avg} ${HR_CFG.unit}`
                    : `-- ${HR_CFG.unit}`}
                </span>
              </div>
            </div>

            <VitalsChart
              points={chartPoints}
              yMin={HR_CFG.min}
              yMax={HR_CFG.max}
              yTicks={HR_CFG.ticks}
              minPoint={chartSummary.minPoint}
              maxPoint={chartSummary.maxPoint}
              label={`Biểu đồ ${HR_CFG.label} 24h qua`}
            />
          </div>
        </div>
      </div>

      {patientError && <div className="dr-msg dr-msg--err">{patientError}</div>}
      {error && <div className="dr-msg dr-msg--err">{error}</div>}
    </div>
  );
}