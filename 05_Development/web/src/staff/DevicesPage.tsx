import { errorMessage } from '../i18n/errors'
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { staffApi } from '../api/staff/staffApi';
import type { Device, DeviceStatus, PatientRef } from '../api/staff/staffApi';
import { fmtSync } from './staffFormat';
import { Chip, IconAlert, IconCheck, IconPhone, PatientCell, StatCard } from './StaffUi';

const STATUS: Record<DeviceStatus, { tone: 'green' | 'grey'; label: string }> = {
  ACTIVE: { tone: 'green', label: 'Đang dùng' },
  FREE: { tone: 'grey', label: 'Chưa gán' },
};

/**
 * UC-35 Manage Devices (mock-up ST_ThietBi): the center's watches and the patient who wears each one.
 * A new watch is registered with its code; clicking a row assigns that watch to another patient or takes it
 * back. The watch's readings and the doctor's personal thresholds follow the assigned patient.
 */
export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [patients, setPatients] = useState<PatientRef[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The watch being edited (a clicked row); null while adding a new one.
  const [editing, setEditing] = useState<Device | null>(null);
  const [code, setCode] = useState('');
  const [patientId, setPatientId] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = () => staffApi.listDevices().then(setDevices);

  useEffect(() => {
    let alive = true;
    Promise.all([staffApi.listDevices(), staffApi.listPatients()])
      .then(([d, p]) => {
        if (!alive) return;
        setDevices(d);
        setPatients(p);
      })
      .catch((err: unknown) => alive && setLoadError(errorMessage(err)));
    return () => { alive = false; };
  }, []);

  // Code of the watch each patient wears, to show it in the patient list.
  const watchOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of devices) if (d.patient) map.set(d.patient.id, d.code);
    return map;
  }, [devices]);

  const total = devices.length;
  const inUse = devices.filter(d => d.status === 'ACTIVE').length;
  const free = total - inUse;

  const pick = (d: Device) => {
    setEditing(d); setCode(d.code); setPatientId(d.patient?.id ?? ''); setMsg(null);
  };
  const clear = () => { setEditing(null); setCode(''); setPatientId(''); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setMsg(null);
    try {
      if (editing) {
        await staffApi.assignDevice(editing.id, patientId);
        setMsg({ ok: true, text: patientId ? 'Đã gán thiết bị.' : 'Đã thu hồi thiết bị.' });
      } else {
        await staffApi.createDevice(code, patientId);
        setMsg({ ok: true, text: 'Đã thêm thiết bị.' });
      }
      await reload();
      clear();
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const unchanged = editing !== null && (editing.patient?.id ?? '') === patientId;

  return (
    <div className="st-page">
      {loadError && <div className="st-msg st-msg--err">{loadError}</div>}
      <div className="st-stats">
        <StatCard tone="blue" icon={<IconPhone />} label="Tổng thiết bị" value={total} />
        <StatCard tone="green" icon={<IconCheck />} label="Đang dùng" value={inUse} />
        <StatCard tone="red" icon={<IconAlert />} label="Chưa gán" value={free} />
      </div>

      <div className="st-split">
        <div className="st-card st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th>Mã</th><th>Bệnh nhân</th><th>Trạng thái</th><th>Gán lúc</th><th>Đo lần cuối</th>
              </tr>
            </thead>
            <tbody>
              {devices.map(d => (
                <tr key={d.id} className="st-row-click" onClick={() => pick(d)}
                  aria-selected={editing?.id === d.id}>
                  <td>{d.code}</td>
                  <td><PatientCell patient={d.patient} /></td>
                  <td><Chip tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Chip></td>
                  <td>{d.patient ? fmtSync(d.assignedAt) : '-'}</td>
                  <td>{fmtSync(d.lastReadingAt)}</td>
                </tr>
              ))}
              {devices.length === 0 && <tr><td colSpan={5} className="st-empty">Chưa có thiết bị.</td></tr>}
            </tbody>
          </table>
        </div>

        <form className="st-card st-panel" onSubmit={submit}>
          <h3>{editing ? `Gán thiết bị ${editing.code}` : 'Thêm thiết bị'}</h3>
          <div className="st-field">
            <label htmlFor="dev-code">Mã thiết bị</label>
            <div className="st-input-icon">
              <IconPhone size={16} />
              <input id="dev-code" className="st-input" value={code} disabled={editing !== null}
                onChange={e => setCode(e.target.value)} placeholder="Ví dụ: WATCH-COM6-01" maxLength={100} />
            </div>
          </div>
          <div className="st-field">
            <label htmlFor="dev-patient">Gán cho bệnh nhân</label>
            <select id="dev-patient" className="st-input" value={patientId}
              onChange={e => setPatientId(e.target.value)}>
              <option value="">{editing ? 'Không gán (thu hồi thiết bị)' : 'Chưa gán'}</option>
              {patients.map(p => {
                const worn = watchOf.get(p.id);
                const other = worn && worn !== editing?.code ? ` · đang đeo ${worn}` : '';
                return <option key={p.id} value={p.id}>{p.name} ({p.code}){other}</option>;
              })}
            </select>
          </div>
          {msg && <div className={`st-msg ${msg.ok ? 'st-msg--ok' : 'st-msg--err'}`}>{msg.text}</div>}
          <button type="submit" className="st-btn st-btn--block"
            disabled={saving || !code.trim() || unchanged}>
            <IconCheck size={18} /> {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm thiết bị'}
          </button>
          {editing && (
            <button type="button" className="st-btn st-btn--ghost st-btn--block" onClick={clear} disabled={saving}>
              Thêm thiết bị mới
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
