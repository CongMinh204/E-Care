import { errorMessage, useI18n } from '../i18n/context'
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { staffApi } from '../api/staff/staffApi';
import type { Device, DeviceStatus, PatientRef } from '../api/staff/staffApi';
import { fmtSync } from './staffFormat';
import { Chip, IconAlert, IconCheck, IconPhone, PatientCell, StatCard } from './StaffUi';

const STATUS: Record<DeviceStatus, { tone: 'green' | 'red' | 'grey'; label: string }> = {
  CONNECTED: { tone: 'green', label: 'Kết nối' },
  DISCONNECTED: { tone: 'red', label: 'Mất kết nối' },
  READY: { tone: 'grey', label: 'Sẵn sàng' },
};

export default function DevicesPage() {
  const { t } = useI18n()
  const [devices, setDevices] = useState<Device[]>([]);
  const [patients, setPatients] = useState<PatientRef[]>([]);
  const [code, setCode] = useState('');
  const [patientId, setPatientId] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = () => staffApi.listDevices().then(setDevices);

  useEffect(() => {
    let alive = true;
    Promise.all([staffApi.listDevices(), staffApi.listPatients()]).then(([d, p]) => {
      if (!alive) return;
      setDevices(d); setPatients(p);
    });
    return () => { alive = false; };
  }, []);

  const total = devices.length;
  const connected = devices.filter(d => d.status === 'CONNECTED').length;
  const lost = devices.filter(d => d.status === 'DISCONNECTED').length;

  // Clicking a row fills the form (to change the assigned patient)
  const pick = (d: Device) => { setCode(d.code); setPatientId(d.patient?.id ?? ''); setMsg(null); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setMsg(null);
    try {
      await staffApi.saveDevice(code, patientId);
      await reload();
      setMsg({ ok: true, text: 'Đã lưu thiết bị.' });
      setCode(''); setPatientId('');
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(t, err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="st-page">
      <div className="st-sample">Dữ liệu mẫu: chức năng này chưa có API, thay đổi sẽ mất khi tải lại trang.</div>
      <div className="st-stats">
        <StatCard tone="blue" icon={<IconPhone />} label="Tổng thiết bị" value={total} />
        <StatCard tone="green" icon={<IconCheck />} label="Đang kết nối" value={connected} />
        <StatCard tone="red" icon={<IconAlert />} label="Mất kết nối" value={lost}
          note={lost > 0 ? 'Cần kiểm tra' : undefined} />
      </div>

      <div className="st-split">
        <div className="st-card st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th>Mã</th><th>Bệnh nhân</th><th>Loại</th><th>Trạng thái</th><th>Pin</th>
                <th>Đồng bộ lần cuối</th>
              </tr>
            </thead>
            <tbody>
              {devices.map(d => (
                <tr key={d.code} className="st-row-click" onClick={() => pick(d)}>
                  <td>{d.code}</td>
                  <td><PatientCell patient={d.patient} /></td>
                  <td>{d.type}</td>
                  <td><Chip tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Chip></td>
                  <td className={d.battery < 20 ? 'st-low' : undefined}>{d.battery}%</td>
                  <td>{fmtSync(d.lastSync)}</td>
                </tr>
              ))}
              {devices.length === 0 && <tr><td colSpan={6} className="st-empty">Chưa có thiết bị.</td></tr>}
            </tbody>
          </table>
        </div>

        <form className="st-card st-panel" onSubmit={submit}>
          <h3>Thêm / gán thiết bị</h3>
          <div className="st-field">
            <label htmlFor="dev-code">Mã thiết bị</label>
            <div className="st-input-icon">
              <IconPhone size={16} />
              <input id="dev-code" className="st-input" value={code}
                onChange={e => setCode(e.target.value)} placeholder="Ví dụ: SW-1061" maxLength={30} />
            </div>
          </div>
          <div className="st-field">
            <label htmlFor="dev-patient">Gán cho bệnh nhân</label>
            <select id="dev-patient" className="st-input" value={patientId}
              onChange={e => setPatientId(e.target.value)}>
              <option value="">Chọn bệnh nhân</option>
              {patients.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
            </select>
          </div>
          {msg && <div className={`st-msg ${msg.ok ? 'st-msg--ok' : 'st-msg--err'}`}>{msg.text}</div>}
          <button type="submit" className="st-btn st-btn--block" disabled={saving || !code.trim()}>
            <IconCheck size={18} /> {saving ? 'Đang lưu...' : 'Lưu thiết bị'}
          </button>
        </form>
      </div>
    </div>
  );
}
