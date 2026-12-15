import { errorMessage } from '../i18n/errors'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { staffApi } from '../api/staff/staffApi';
import type { StaffAlertPatient } from '../api/staff/staffApi';
import { fmtWhen } from './staffFormat';
import { Chip, IconAlert, IconCheck, IconDoc, PatientCell, StatCard } from './StaffUi';
import { SEVERITY } from './alertLabels';

type Filter = 'ALL' | 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'OPEN', label: 'Có cảnh báo đang mở' },
  { key: 'ACKNOWLEDGED', label: 'Đã xác nhận' },
  { key: 'RESOLVED', label: 'Đã xử lý hết' },
];

const POLL_MS = 5_000;

function matches(row: StaffAlertPatient, filter: Filter): boolean {
  if (filter === 'OPEN') return row.openCount > 0;
  if (filter === 'ACKNOWLEDGED') return row.acknowledgedCount > 0;
  if (filter === 'RESOLVED') return row.openCount + row.acknowledgedCount === 0;
  return true;
}

/** Staff alert overview (UC-39): one row per patient who has alerts; "Chi tiết" opens the patient's alerts. */
export default function AlertsPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<StaffAlertPatient[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const aliveRef = useRef(true);
  const inFlightRef = useRef(false);

  const fetchRows = useCallback(async (silent: boolean) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const d = await staffApi.listAlertPatients();
      if (!aliveRef.current) return;
      setRows(d);
      if (!silent) setError(null);
    } catch (e) {
      if (!aliveRef.current) return;
      if (!silent) setError(errorMessage(e));
    } finally {
      inFlightRef.current = false;
      if (aliveRef.current && !silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    void fetchRows(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void fetchRows(true);
    }, POLL_MS);
    return () => {
      aliveRef.current = false;
      window.clearInterval(timer);
    };
  }, [fetchRows]);

  const withOpen = rows.filter(r => r.openCount > 0).length;
  const withAcked = rows.filter(r => r.acknowledgedCount > 0).length;
  const allResolved = rows.filter(r => r.openCount + r.acknowledgedCount === 0).length;

  const shown = useMemo(() => rows.filter(r => matches(r, filter)), [rows, filter]);

  return (
    <div className="st-page">
      <div className="st-stats">
        <StatCard tone="red" icon={<IconAlert />} label="Bệnh nhân có cảnh báo đang mở" value={withOpen}
          note={withOpen > 0 ? 'Cần theo dõi' : undefined} />
        <StatCard tone="blue" icon={<IconCheck />} label="Bệnh nhân có cảnh báo đã xác nhận" value={withAcked} />
        <StatCard tone="green" icon={<IconDoc />} label="Bệnh nhân đã xử lý hết" value={allResolved} />
      </div>

      <div className="st-filters">
        {FILTERS.map(f => (
          <button key={f.key} type="button"
            className={`st-pill ${filter === f.key ? 'st-pill--on' : ''}`}
            onClick={() => setFilter(f.key)}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="st-card st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>Bệnh nhân</th><th>Cảnh báo gần nhất</th><th>Mức độ cao nhất</th>
              <th>Đang mở</th><th>Đã xác nhận</th><th>Đã xử lý</th><th>Bác sĩ phụ trách</th><th />
            </tr>
          </thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.patient.id}>
                <td><PatientCell patient={r.patient} /></td>
                <td>
                  <div>{r.latestTitle}</div>
                  <small className="st-muted">{fmtWhen(r.latestAt)}</small>
                </td>
                <td>
                  {r.highestSeverity
                    ? <Chip tone={SEVERITY[r.highestSeverity].tone}>{SEVERITY[r.highestSeverity].label}</Chip>
                    : <span className="st-muted">-</span>}
                </td>
                <td>{r.openCount > 0 ? <Chip tone="red">{r.openCount}</Chip> : 0}</td>
                <td>{r.acknowledgedCount}</td>
                <td>{r.resolvedCount}</td>
                <td>{r.doctor ?? <span className="st-muted">Chưa phân công</span>}</td>
                <td>
                  <button type="button" className="st-btn st-btn--ghost"
                    onClick={() => navigate(`/staff/alerts/${r.patient.id}`)}>
                    Chi tiết
                  </button>
                </td>
              </tr>
            ))}
            {!loading && shown.length === 0 && (
              <tr><td colSpan={8} className="st-empty">Không có bệnh nhân nào có cảnh báo.</td></tr>
            )}
            {loading && <tr><td colSpan={8} className="st-empty">Đang tải...</td></tr>}
          </tbody>
        </table>
      </div>
      {error && <div className="st-msg st-msg--err">{error}</div>}
    </div>
  );
}
