import { errorMessage, useI18n } from '../i18n/context'
import { useEffect, useState } from 'react';
import type { DoctorPatient, VitalReading } from '../api/doctor/doctorApi';
import { doctorApi } from '../api/doctor/doctorApi';
import { fmtShort } from './doctorFormat';
import type { PatientTabKey } from './doctorFormat';
import { Chip, PatientHeader, PatientTabs } from './DoctorUi';
import VitalsChart from './VitalsChart';

type Metric = 'hr' | 'spo2';
const CFG = {
  hr: { label: 'Nhịp tim', min: 60, max: 140, ticks: [60, 80, 100, 120, 140],
    band: [60, 100] as [number, number], note: 'Vùng xanh: 60 đến 100 bpm.' },
  spo2: { label: 'SpO₂', min: 85, max: 100, ticks: [85, 90, 95, 100],
    band: [94, 100] as [number, number], note: 'Vùng xanh: 94 đến 100%.' },
};

type Props = {
  patientId: string; // from the URL (/doctor/patients/:id)
  onHandleAlert?: () => void; // e.g. open the alert list
  onTabChange?: (key: PatientTabKey) => void; // switch to another tab of the profile
};

export default function VitalsChartPage({ patientId, onHandleAlert, onTabChange }: Props) {
  const { t } = useI18n()
  const [patient, setPatient] = useState<DoctorPatient | null>(null);
  const [readings, setReadings] = useState<VitalReading[]>([]);
  const [metric, setMetric] = useState<Metric>('hr');
  const [error, setError] = useState<string | null>(null);
  const [patientError, setPatientError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    doctorApi.getPatient(patientId)
      .then(p => { if (alive) setPatient(p); })
      .catch(e => { if (alive) setPatientError(errorMessage(t, e)); });
    return () => { alive = false; };
  }, [patientId, t]);

  // The watch sends data all the time, so reload every 10 seconds.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await doctorApi.listVitals(patientId);
        if (!alive) return;
        setReadings(r); setNow(Date.now()); setError(null);
      } catch (e) {
        if (alive) setError(errorMessage(t, e));
      }
    };
    void load();
    const timer = setInterval(load, 10_000);
    return () => { alive = false; clearInterval(timer); };
  }, [patientId, t]);

  const cfg = CFG[metric];
  const points = readings.map(r => ({ t: r.t, v: metric === 'hr' ? r.hr : r.spo2 }));

  // Abnormal point: highest heart rate (> 120) or lowest SpO2 (< 94)
  const extreme = points.reduce<{ t: number; v: number } | null>((p, c) => {
    if (!p) return c;
    return (metric === 'hr' ? c.v > p.v : c.v < p.v) ? c : p;
  }, null);
  const mark = extreme && (metric === 'hr' ? extreme.v > 120 : extreme.v < 94) ? extreme : null;

  const latest = [...readings].sort((a, b) => b.t - a.t).slice(0, 6);

  return (
    <div className="dr-page">
      {patient && <PatientHeader patient={patient} onHandleAlert={onHandleAlert} />}
      <PatientTabs active="vitals" onChange={onTabChange} />

      <div className="dr-card dr-section">
        <div className="dr-section__head">
          <h3>{cfg.label} 24 giờ qua</h3>
          {mark && <Chip tone="amber">Có đỉnh bất thường</Chip>}
        </div>
        <div className="dr-filters">
          {(['hr', 'spo2'] as const).map(m => (
            <button key={m} type="button" className={`dr-pill ${metric === m ? 'dr-pill--on' : ''}`}
              onClick={() => setMetric(m)}>{CFG[m].label}</button>
          ))}
        </div>
        <VitalsChart points={points} from={now - 24 * 3600_000} to={now} yMin={cfg.min} yMax={cfg.max}
          yTicks={cfg.ticks} band={cfg.band} mark={mark} label={`Biểu đồ ${cfg.label} 24 giờ qua`} />
        <p className="dr-foot">
          {points.length < 2
            ? 'Chưa đủ dữ liệu. Đặt ngón tay lên cảm biến, mỗi 30 giây sẽ có thêm một điểm. '
            : ''}
          {cfg.note}
        </p>
      </div>

      <div className="dr-card dr-section">
        <h3>Các lần đo gần nhất</h3>
        <div className="dr-table-wrap">
          <table className="dr-table">
            <thead>
              <tr><th>Thời điểm</th><th>Nhịp tim</th><th>SpO₂</th><th>Nguồn</th></tr>
            </thead>
            <tbody>
              {latest.map(r => (
                <tr key={r.t}>
                  <td>{fmtShort(r.t)}</td>
                  <td className={r.hr > 100 || r.hr < 60 ? 'dr-bad' : undefined}>{r.hr} bpm</td>
                  <td className={r.spo2 < 94 ? 'dr-bad' : undefined}>{r.spo2} %</td>
                  <td><Chip tone="green">Đồng hồ</Chip></td>
                </tr>
              ))}
              {latest.length === 0 && <tr><td colSpan={4} className="dr-empty">Chưa có lần đo nào.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {patientError && <div className="dr-msg dr-msg--err">{patientError}</div>}
      {error && <div className="dr-msg dr-msg--err">{error}</div>}
    </div>
  );
}
