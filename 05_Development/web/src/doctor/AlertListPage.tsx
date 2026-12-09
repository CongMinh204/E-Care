import { errorMessage, useI18n } from '../i18n/context'
import { useEffect, useState } from 'react';
import { doctorApi } from '../api/doctor/doctorApi';
import type { AlertStatus, DoctorAlert, Severity } from '../api/doctor/doctorApi';
import { fmtDay } from './doctorFormat';
import { Chip, IconCheck, IconPulse, IconSliders } from './DoctorUi';

type Filter = 'ALL' | AlertStatus;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'OPEN', label: 'Đang mở' },
  { key: 'ACKNOWLEDGED', label: 'Đã xác nhận' },
  { key: 'RESOLVED', label: 'Đã xử lý' },
];
const STATUS: Record<AlertStatus, { tone: 'red' | 'blue' | 'green'; label: string }> = {
  OPEN: { tone: 'red', label: 'Đang mở' },
  ACKNOWLEDGED: { tone: 'blue', label: 'Đã xác nhận' },
  RESOLVED: { tone: 'green', label: 'Đã xử lý' },
};
const SEVERITY: Record<Severity, { tone: 'red' | 'amber'; label: string }> = {
  CRITICAL: { tone: 'red', label: 'Nghiêm trọng' },
  WARNING: { tone: 'amber', label: 'Cảnh báo' },
};

export default function AlertListPage() {
  const { t } = useI18n()
  const [list, setList] = useState<DoctorAlert[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [selId, setSelId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    doctorApi.listAlerts()
      .then(d => { if (alive) setList(d); })
      .catch(e => { if (alive) setError(errorMessage(t, e)); });
    return () => { alive = false; };
  }, []);

  const shown = filter === 'ALL' ? list : list.filter(a => a.status === filter);
  const sel = shown.find(a => a.id === selId) ?? shown[0] ?? null;
  const noteValue = sel ? (drafts[sel.id] ?? sel.note) : '';

  const apply = (next: DoctorAlert) => setList(cur => cur.map(a => (a.id === next.id ? next : a)));

  const run = async (job: () => Promise<DoctorAlert>) => {
    setBusy(true); setError(null);
    try { apply(await job()); }
    catch (e) { setError(errorMessage(t, e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="dr-page">
      <div className="dr-filters">
        {FILTERS.map(f => (
          <button key={f.key} type="button" className={`dr-pill ${filter === f.key ? 'dr-pill--on' : ''}`}
            onClick={() => setFilter(f.key)}>{f.label}</button>
        ))}
      </div>

      <div className="dr-md">
        <div className="dr-card dr-list">
          {shown.map(a => (
            <button key={a.id} type="button" onClick={() => setSelId(a.id)}
              className={`dr-list__item ${sel?.id === a.id ? 'dr-list__item--on' : ''}`}>
              <span className="dr-list__row">
                <strong>{a.title}</strong>
                <Chip tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Chip>
              </span>
              <small>{a.patient.name} · {fmtDay(a.at, true)}</small>
            </button>
          ))}
          {shown.length === 0 && <div className="dr-empty">Không có cảnh báo nào.</div>}
        </div>

        {sel ? (
          <div className="dr-card dr-detail">
            <div className="dr-detail__head">
              <h3>{sel.title}</h3>
              <Chip tone={SEVERITY[sel.severity].tone}>{SEVERITY[sel.severity].label}</Chip>
            </div>
            <p className="dr-detail__meta">
              {sel.patient.name} · {fmtDay(sel.at, true)} · {STATUS[sel.status].label}
            </p>

            <div className="dr-tiles">
              {sel.facts.map(f => (
                <div key={f.label} className="dr-tile">
                  <span className={`dr-tile__icon ${f.kind === 'reading' ? 'dr-tile__icon--red' : 'dr-tile__icon--amber'}`}>
                    {f.kind === 'reading' ? <IconPulse /> : <IconSliders />}
                  </span>
                  <span>
                    <small>{f.label}</small>
                    <strong>{f.value}</strong>
                  </span>
                </div>
              ))}
            </div>

            <label className="dr-label" htmlFor="alert-note">Ghi chú xử lý</label>
            <textarea id="alert-note" className="dr-textarea" value={noteValue}
              readOnly={sel.status === 'RESOLVED'} maxLength={500}
              onChange={e => setDrafts(d => ({ ...d, [sel.id]: e.target.value }))}
              placeholder="Ghi chú sau khi liên hệ bệnh nhân..." />

            {error && <div className="dr-msg dr-msg--err">{error}</div>}
            <div className="dr-actions">
              <button type="button" className="dr-btn dr-btn--soft"
                disabled={busy || sel.status !== 'OPEN'}
                onClick={() => run(() => doctorApi.acknowledgeAlert(sel.id))}>
                <IconCheck /> Xác nhận đã nhận
              </button>
              <button type="button" className="dr-btn"
                disabled={busy || sel.status === 'RESOLVED'}
                onClick={() => run(() => doctorApi.resolveAlert(sel.id, noteValue))}>
                <IconCheck /> Đánh dấu đã xử lý
              </button>
            </div>
          </div>
        ) : (
          <div className="dr-card dr-detail dr-empty">Chọn một cảnh báo để xem chi tiết.</div>
        )}
      </div>
    </div>
  );
}
