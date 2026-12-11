import { errorMessage, useI18n } from '../i18n/context'
import { useEffect, useState } from 'react';
import { doctorApi } from '../api/doctor/doctorApi';
import type { SymptomReportItem, SymptomSeverity } from '../api/doctor/doctorApi';
import { fmtDay } from './doctorFormat';
import { Chip, IconChat } from './DoctorUi';

type Filter = 'ALL' | 'SENT' | 'REPLIED';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'SENT', label: 'Chờ phản hồi' },
  { key: 'REPLIED', label: 'Đã phản hồi' },
];
const LEVEL: Record<SymptomSeverity, string> = { MILD: 'nhẹ', MODERATE: 'vừa', SEVERE: 'nặng' };

const statusChip = (r: SymptomReportItem) =>
  r.status === 'REPLIED'
    ? <Chip tone="green">Đã phản hồi</Chip>
    : <Chip tone="amber">Chờ phản hồi</Chip>;

export default function SymptomReportsPage() {
  const { t } = useI18n()
  const [list, setList] = useState<SymptomReportItem[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [selId, setSelId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    doctorApi.listSymptomReports()
      .then(d => { if (alive) setList(d); })
      .catch(e => { if (alive) setError(errorMessage(t, e)); });
    return () => { alive = false; };
  }, []);

  const shown = filter === 'ALL' ? list : list.filter(r => r.status === filter);
  const sel = shown.find(r => r.id === selId) ?? shown[0] ?? null;
  const draft = sel ? (drafts[sel.id] ?? '') : '';

  const send = async () => {
    if (!sel) return;
    setBusy(true); setError(null);
    try {
      const next = await doctorApi.replySymptom(sel.id, draft);
      setList(cur => cur.map(r => (r.id === next.id ? next : r)));
      setDrafts(d => ({ ...d, [sel.id]: '' }));
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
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
          {shown.map(r => (
            <button key={r.id} type="button" onClick={() => setSelId(r.id)}
              className={`dr-list__item ${sel?.id === r.id ? 'dr-list__item--on' : ''}`}>
              <span className="dr-list__row">
                <strong>{r.symptoms.join(', ')}</strong>
                {statusChip(r)}
              </span>
              <small>{r.patient.name} · {fmtDay(r.createdAt, false)}</small>
            </button>
          ))}
          {shown.length === 0 && <div className="dr-empty">Không có báo cáo nào.</div>}
        </div>

        {sel ? (
          <div className="dr-card dr-detail">
            <div className="dr-detail__head">
              <h3>{sel.symptoms.join(', ')}</h3>
              {statusChip(sel)}
            </div>
            <p className="dr-detail__meta">
              {sel.patient.name} · {fmtDay(sel.createdAt, true)} · Mức độ {LEVEL[sel.severity]} ·{' '}
              {sel.dangerous
                ? <strong className="dr-danger">Bệnh nhân đánh dấu nguy hiểm</strong>
                : 'Bệnh nhân không đánh dấu nguy hiểm'}
            </p>

            <div className="dr-quote">
              <small>Ghi chú của bệnh nhân</small>
              <p>{sel.note || 'Không có ghi chú.'}</p>
            </div>

            <label className="dr-label" htmlFor="sym-reply">Phản hồi của bác sĩ</label>
            {sel.status === 'REPLIED' && sel.reply ? (
              <div className="dr-reply">
                <p>{sel.reply.message}</p>
                <small>{sel.reply.doctor} · {fmtDay(sel.reply.at, true)}</small>
              </div>
            ) : (
              <>
                <textarea id="sym-reply" className="dr-textarea" value={draft} maxLength={1000}
                  onChange={e => setDrafts(d => ({ ...d, [sel.id]: e.target.value }))}
                  placeholder="Nhập phản hồi gửi cho bệnh nhân..." />
                {error && <div className="dr-msg dr-msg--err">{error}</div>}
                <div className="dr-actions">
                  <button type="button" className="dr-btn" disabled={busy || !draft.trim()} onClick={send}>
                    <IconChat /> {busy ? 'Đang gửi...' : 'Gửi phản hồi'}
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="dr-card dr-detail dr-empty">Chọn một báo cáo để xem chi tiết.</div>
        )}
      </div>
    </div>
  );
}
