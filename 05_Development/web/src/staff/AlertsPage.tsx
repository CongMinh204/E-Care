import { errorMessage, useI18n } from '../i18n/context'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { staffApi } from '../api/staff/staffApi';
import type { AlertStatus, Severity, StaffAlert } from '../api/staff/staffApi';
import { fmtWhen } from './staffFormat';
import { Chip, IconAlert, IconCheck, IconDoc, PatientCell, StatCard } from './StaffUi';

type Filter = 'ALL' | AlertStatus;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'OPEN', label: 'Đang mở' },
  { key: 'ACKNOWLEDGED', label: 'Đã xác nhận' },
  { key: 'RESOLVED', label: 'Đã xử lý' },
];

const SEVERITY: Record<Severity, { tone: 'red' | 'amber'; label: string }> = {
  CRITICAL: { tone: 'red', label: 'Nghiêm trọng' },
  WARNING: { tone: 'amber', label: 'Cảnh báo' },
};
const STATUS: Record<AlertStatus, { tone: 'red' | 'blue' | 'green'; label: string }> = {
  OPEN: { tone: 'red', label: 'Đang mở' },
  ACKNOWLEDGED: { tone: 'blue', label: 'Đã xác nhận' },
  RESOLVED: { tone: 'green', label: 'Đã xử lý' },
};

const WEEK_MS = 7 * 24 * 3600 * 1000;
const POLL_MS = 2_000;

export default function AlertsPage() {
  const { t } = useI18n()
  const [list, setList] = useState<StaffAlert[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const aliveRef = useRef(true);
  const inFlightRef = useRef(false);

  const fetchAlerts = useCallback(
    async (silent: boolean) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const d = await staffApi.listAlerts();
        if (!aliveRef.current) return;
        setList(d);
        if (!silent) setError(null);
      } catch (e) {
        if (!aliveRef.current) return;
        if (!silent) setError(errorMessage(t, e));
      } finally {
        inFlightRef.current = false;
        if (aliveRef.current && !silent) setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    aliveRef.current = true;
    void fetchAlerts(false);

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAlerts(true);
      }
    }, POLL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchAlerts(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      aliveRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchAlerts]);

  const open = list.filter(a => a.status === 'OPEN').length;
  const acked = list.filter(a => a.status === 'ACKNOWLEDGED').length;
  const resolved7d = list.filter(a =>
    a.status === 'RESOLVED' && Date.now() - new Date(a.at).getTime() <= WEEK_MS).length;

  const shown = useMemo(
    () => (filter === 'ALL' ? list : list.filter(a => a.status === filter)),
    [list, filter],
  );

  return (
    <div className="st-page">
      <div className="st-stats">
        <StatCard tone="red" icon={<IconAlert />} label="Đang mở" value={open}
          note={open > 0 ? 'Cần theo dõi' : undefined} />
        <StatCard tone="blue" icon={<IconCheck />} label="Đã xác nhận" value={acked} />
        <StatCard tone="green" icon={<IconDoc />} label="Đã xử lý (7 ngày)" value={resolved7d} />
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
              <th>Bệnh nhân</th><th>Cảnh báo</th><th>Thời điểm</th>
              <th>Mức độ</th><th>Trạng thái</th><th>Bác sĩ phụ trách</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(a => (
              <tr key={a.id}>
                <td><PatientCell patient={a.patient} /></td>
                <td>{a.title}</td>
                <td>{fmtWhen(a.at)}</td>
                <td><Chip tone={SEVERITY[a.severity].tone}>{SEVERITY[a.severity].label}</Chip></td>
                <td><Chip tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Chip></td>
                <td>{a.doctor}</td>
              </tr>
            ))}
            {!loading && shown.length === 0 && (
              <tr><td colSpan={6} className="st-empty">Không có cảnh báo nào.</td></tr>
            )}
            {loading && <tr><td colSpan={6} className="st-empty">Đang tải...</td></tr>}
          </tbody>
        </table>
      </div>
      {error && <div className="st-msg st-msg--err">{error}</div>}
    </div>
  );
}