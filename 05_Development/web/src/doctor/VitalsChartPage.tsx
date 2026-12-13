import { errorMessage, useI18n } from '../i18n/context';
import { useEffect, useMemo, useState } from 'react';
import type { DoctorPatient, VitalReading } from '../api/doctor/doctorApi';
import { doctorApi } from '../api/doctor/doctorApi';
import type { PatientTabKey } from './doctorFormat';
import { PatientHeader, PatientTabs } from './DoctorUi';
import VitalsChart from './VitalsChart';

const HR_CFG = {
  label: 'nhịp tim',
  unit: 'bpm',
  min: 40,
  max: 140,
  ticks: [140, 120, 100, 80, 60, 40],
  lowCardTitle: 'Nhịp tim thấp nhất',
  highCardTitle: 'Nhịp tim cao nhất',
  avgCardTitle: 'Nhịp tim trung bình',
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

const readStoredRecent5 = (storageKey: string): VitalReading[] => {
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
      .slice(0, 5);
  } catch {
    return [];
  }
};

export default function VitalsChartPage({
  patientId,
  onHandleAlert,
  onTabChange,
}: Props) {
  const { t } = useI18n();
  const storageKey5 = `ecare_recent_5_${patientId || 'default'}`;

  const [patient, setPatient] = useState<DoctorPatient | null>(null);
  const [readings, setReadings] = useState<VitalReading[]>([]);
  const [fromHour, setFromHour] = useState<number>(21);
  const [toHour, setToHour] = useState<number>(24);
  const [persisted5, setPersisted5] = useState<VitalReading[]>(() =>
    readStoredRecent5(storageKey5),
  );
  const [error, setError] = useState<string | null>(null);
  const [patientError, setPatientError] = useState<string | null>(null);

  useEffect(() => {
    setPersisted5(readStoredRecent5(storageKey5));
  }, [storageKey5]);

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
    setPersisted5((prev) => {
      const mergedByTime = new Map<number, VitalReading>();
      for (const item of [...prev, ...readings]) {
        const existing = mergedByTime.get(item.t);
        if (!existing || item.t >= existing.t) {
          mergedByTime.set(item.t, item);
        }
      }
      const top5Desc = Array.from(mergedByTime.values())
        .sort((a, b) => b.t - a.t)
        .slice(0, 5);
      try {
        localStorage.setItem(storageKey5, JSON.stringify(top5Desc));
      } catch {
        // Bỏ qua lỗi bộ nhớ trình duyệt
      }
      return top5Desc;
    });
  }, [readings, storageKey5]);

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
    () => [...persisted5].sort((a, b) => b.t - a.t).slice(0, 5),
    [persisted5],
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

      {/* Hàng trên: Col 2 bên trái (Bộ lọc) + Col 10 bên phải (Biểu đồ nhịp tim 24h) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: 14,
          marginBottom: 14,
          alignItems: 'stretch',
        }}
      >
        {/* Col 2: Bộ lọc chỉ số 24h qua */}
        <div
          className="dr-card dr-section"
          style={{
            gridColumn: 'span 2',
            padding: '12px 12px',
            marginBottom: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 4,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 14, lineHeight: 1.3 }}>
              Bộ lọc 24h qua
            </h3>
            <span
              style={{
                fontSize: 11,
                color: '#64748b',
                whiteSpace: 'nowrap',
              }}
            >
              {filterPoints.length} điểm
            </span>
          </div>

          <div
            style={{
              background: '#f8fafc',
              borderRadius: 10,
              padding: '8px 8px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
              Từ giờ
            </span>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 4,
              }}
            >
              <button
                type="button"
                className="dr-btn"
                style={{ padding: '2px 7px', fontSize: 12 }}
                onClick={() => stepFrom(-1)}
              >
                -
              </button>
              <strong style={{ fontSize: 13 }}>{fmtHour(fromHour)}</strong>
              <button
                type="button"
                className="dr-btn"
                style={{ padding: '2px 7px', fontSize: 12 }}
                onClick={() => stepFrom(1)}
              >
                +
              </button>
            </div>
          </div>

          <div
            style={{
              background: '#f8fafc',
              borderRadius: 10,
              padding: '8px 8px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
              Đến giờ
            </span>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 4,
              }}
            >
              <button
                type="button"
                className="dr-btn"
                style={{ padding: '2px 7px', fontSize: 12 }}
                onClick={() => stepTo(-1)}
              >
                -
              </button>
              <strong style={{ fontSize: 13 }}>{fmtHour(toHour)}</strong>
              <button
                type="button"
                className="dr-btn"
                style={{ padding: '2px 7px', fontSize: 12 }}
                onClick={() => stepTo(1)}
              >
                +
              </button>
            </div>
          </div>

          <div
            style={{
              background: '#f8fafc',
              borderRadius: 10,
              padding: '8px 8px',
            }}
          >
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
              {HR_CFG.lowCardTitle}
            </div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 800,
                color: '#2563eb',
                marginTop: 2,
              }}
            >
              {filterSummary.min !== null
                ? `${filterSummary.min} ${HR_CFG.unit}`
                : `-- ${HR_CFG.unit}`}
            </div>
          </div>

          <div
            style={{
              background: '#f8fafc',
              borderRadius: 10,
              padding: '8px 8px',
            }}
          >
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
              {HR_CFG.highCardTitle}
            </div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 800,
                color: '#dc2626',
                marginTop: 2,
              }}
            >
              {filterSummary.max !== null
                ? `${filterSummary.max} ${HR_CFG.unit}`
                : `-- ${HR_CFG.unit}`}
            </div>
          </div>

          <div
            style={{
              background: '#f8fafc',
              borderRadius: 10,
              padding: '8px 8px',
            }}
          >
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
              {HR_CFG.avgCardTitle}
            </div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 800,
                color: '#0f172a',
                marginTop: 2,
              }}
            >
              {filterSummary.avg !== null
                ? `${filterSummary.avg} ${HR_CFG.unit}`
                : `-- ${HR_CFG.unit}`}
            </div>
          </div>
        </div>

        {/* Col 10: Biểu đồ nhịp tim 24h qua */}
        <div
          className="dr-card dr-section"
          style={{
            gridColumn: 'span 10',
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
                fontSize: 15,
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

      {/* Hàng dưới: Nhịp tim 1 phút gần nhất (tối đa 5 lần, lưu bền khi ngừng đo) */}
      <div
        className="dr-card dr-section"
        style={{ padding: '14px 18px', marginBottom: 0 }}
      >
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
            {visibleRecentRows.length}/5
          </span>
        </div>

        <div
          style={{
            fontSize: 14,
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

      {patientError && <div className="dr-msg dr-msg--err">{patientError}</div>}
      {error && <div className="dr-msg dr-msg--err">{error}</div>}
    </div>
  );
}