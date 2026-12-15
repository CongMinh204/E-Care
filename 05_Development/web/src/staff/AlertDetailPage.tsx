import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { staffApi } from '../api/staff/staffApi';
import type { Severity, StaffAlertDetail } from '../api/staff/staffApi';
import { errorMessage } from '../i18n/errors';
import { fmtWhen } from './staffFormat';
import { Avatar, Chip, IconAlert, IconCheck, IconDoc, IconPhone, StatCard } from './StaffUi';
import { ALERT_TYPE, SEVERITY, STATUS } from './alertLabels';

type SeverityFilter = 'ALL' | Severity;
const SEVERITY_FILTERS: { key: SeverityFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả mức độ' },
  { key: 'CRITICAL', label: 'Nghiêm trọng' },
  { key: 'WARNING', label: 'Cảnh báo' },
];

const POLL_MS = 5_000;

/** A phone number that can be called with one click; "-" when there is none. */
function Phone({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="st-muted">Chưa có số điện thoại</span>;
  return (
    <a href={`tel:${value}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
      <IconPhone size={16} />{value}
    </a>
  );
}

function ContactCard({ role, name, phone, note }:
  { role: string; name: string | null; phone: string | null | undefined; note?: string | null }) {
  return (
    <div className="st-card st-panel" style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <small className="st-muted" style={{ fontWeight: 700, textTransform: 'uppercase' }}>{role}</small>
      <strong style={{ fontSize: 16 }}>{name ?? <span className="st-muted">Chưa có</span>}</strong>
      {note && <small className="st-muted">{note}</small>}
      {name && <Phone value={phone} />}
    </div>
  );
}

/** Staff alert detail of one patient (UC-39): severities of the alerts and who to call. */
export default function AlertDetailPage() {
  const { patientId = '' } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<StaffAlertDetail | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [severity, setSeverity] = useState<SeverityFilter>('ALL');
  const aliveRef = useRef(true);

  const load = useCallback(async (silent: boolean) => {
    try {
      const d = await staffApi.getAlertDetail(patientId);
      if (!aliveRef.current) return;
      setDetail(d);
      setError(null);
    } catch (e) {
      if (!aliveRef.current || silent) return;
      setDetail(null);
      setError(errorMessage(e));
    } finally {
      if (aliveRef.current) setLoadedId(patientId);
    }
  }, [patientId]);

  useEffect(() => {
    aliveRef.current = true;
    void load(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, POLL_MS);
    return () => {
      aliveRef.current = false;
      window.clearInterval(timer);
    };
  }, [load]);

  const alerts = useMemo(() => detail?.alerts ?? [], [detail]);
  const unresolved = alerts.filter(a => a.state !== 'RESOLVED');
  const criticalOpen = unresolved.filter(a => a.severity === 'CRITICAL').length;
  const warningOpen = unresolved.filter(a => a.severity === 'WARNING').length;
  const resolved = alerts.length - unresolved.length;
  const shown = severity === 'ALL' ? alerts : alerts.filter(a => a.severity === severity);
  const loading = loadedId !== patientId;

  return (
    <div className="st-page">
      <div className="st-toolbar">
        <button type="button" className="st-btn st-btn--ghost" onClick={() => navigate('/staff/alerts')}>
          ← Quay lại danh sách cảnh báo
        </button>
      </div>

      {loading && <div className="st-card st-panel st-muted">Đang tải cảnh báo...</div>}
      {error && <div className="st-card st-panel st-msg st-msg--err">{error}</div>}

      {!loading && detail && (
        <>
          <div className="st-card st-panel">
            <span className="st-patient">
              <Avatar name={detail.patient.name} />
              <span>
                <strong style={{ fontSize: 18 }}>{detail.patient.name}</strong>
                <small>Mã BN: {detail.patient.code}</small>
              </span>
            </span>
          </div>

          <div className="st-stats">
            <StatCard tone="red" icon={<IconAlert />} label="Nghiêm trọng chưa xử lý" value={criticalOpen}
              note={criticalOpen > 0 ? 'Cần liên hệ ngay' : undefined} />
            <StatCard tone="blue" icon={<IconCheck />} label="Cảnh báo chưa xử lý" value={warningOpen} />
            <StatCard tone="green" icon={<IconDoc />} label="Đã xử lý" value={resolved} />
          </div>

          <h3 style={{ margin: '4px 0 0' }}>Thông tin liên hệ</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <ContactCard role="Bệnh nhân" name={detail.patient.name} phone={detail.patientPhone}
              note={detail.emergencyContact ? `Liên hệ khẩn cấp: ${detail.emergencyContact}` : null} />
            <ContactCard role="Bác sĩ phụ trách" name={detail.responsibleDoctor?.name ?? null}
              phone={detail.responsibleDoctor?.phone} />
            {detail.familyMembers.length === 0 ? (
              <ContactCard role="Người thân" name={null} phone={null} note="Chưa có người thân liên kết" />
            ) : (
              detail.familyMembers.map((f, i) => (
                <ContactCard key={`${f.name}-${i}`}
                  role={f.primaryContact ? 'Người thân (liên hệ chính)' : 'Người thân'}
                  name={f.name} phone={f.phone} note={f.relationship} />
              ))
            )}
          </div>

          <div className="st-filters">
            {SEVERITY_FILTERS.map(f => (
              <button key={f.key} type="button"
                className={`st-pill ${severity === f.key ? 'st-pill--on' : ''}`}
                onClick={() => setSeverity(f.key)}>
                {f.label}
              </button>
            ))}
          </div>

          <div className="st-card st-table-wrap">
            <table className="st-table">
              <thead>
                <tr>
                  <th>Thời điểm</th><th>Loại</th><th>Cảnh báo</th><th>Mức độ</th>
                  <th>Số lần</th><th>Trạng thái</th><th>Ghi chú xử lý</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(a => (
                  <tr key={a.alertId}>
                    <td>{fmtWhen(a.triggeredAt)}</td>
                    <td>{ALERT_TYPE[a.alertType] ?? a.alertType}</td>
                    <td>
                      <div>{a.title}</div>
                      {a.message && a.message !== a.title && <small className="st-muted">{a.message}</small>}
                    </td>
                    <td><Chip tone={SEVERITY[a.severity].tone}>{SEVERITY[a.severity].label}</Chip></td>
                    <td>{a.occurrenceCount ?? 1}</td>
                    <td><Chip tone={STATUS[a.state].tone}>{STATUS[a.state].label}</Chip></td>
                    <td>{a.resolutionNote ?? <span className="st-muted">-</span>}</td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr><td colSpan={7} className="st-empty">Không có cảnh báo nào.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
