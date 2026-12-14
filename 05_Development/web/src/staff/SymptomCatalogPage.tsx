import { errorMessage, useI18n } from '../i18n/context'
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createSymptom, listSymptomCatalog, updateSymptom } from '../api/staff/symptomCatalog';
import type { SymptomCatalogItem as SymptomItem } from '../api/staff/symptomCatalog';
import { Chip, IconCheck, IconPlus, IconSearch } from './StaffUi';

export default function SymptomCatalogPage() {
  const { t } = useI18n()
  const [list, setList] = useState<SymptomItem[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<SymptomItem | null>(null);
  const [name, setName] = useState('');
  const [instant, setInstant] = useState(false);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const reload = () => listSymptomCatalog().then(setList).catch(err => setMsg({ ok: false, text: errorMessage(t, err) }));

  useEffect(() => {
    let alive = true;
    listSymptomCatalog().then(d => { if (alive) setList(d); }).catch(err => { if (alive) setMsg({ ok: false, text: errorMessage(t, err) }); });
    return () => { alive = false; };
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? list.filter(s => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)) : list;
  }, [list, query]);

  const startAdd = () => {
    setEditing(null); setName(''); setInstant(false); setActive(true); setMsg(null);
    nameRef.current?.focus();
  };
  const startEdit = (s: SymptomItem) => {
    setEditing(s); setName(s.name); setInstant(s.isDangerous); setActive(s.isActive); setMsg(null);
    nameRef.current?.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setMsg(null);
    try {
      const input = { name, isDangerous: instant, isActive: active };
      if (editing) await updateSymptom(editing.id, input);
      else await createSymptom(input);
      await reload();
      setMsg({ ok: true, text: editing ? 'Đã cập nhật triệu chứng.' : 'Đã thêm triệu chứng.' });
      setEditing(null); setName(''); setInstant(false); setActive(true);
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(t, err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="st-page">
      <div className="st-toolbar">
        <label className="st-search">
          <IconSearch />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm trong danh mục" />
        </label>
        <button type="button" className="st-btn" onClick={startAdd}>
          <IconPlus /> Thêm mục
        </button>
      </div>

      <div className="st-split">
        <div className="st-card st-table-wrap">
          <table className="st-table">
            <thead>
              <tr><th>Mã</th><th>Triệu chứng</th><th>Cảnh báo ngay</th><th>Trạng thái</th><th /></tr>
            </thead>
            <tbody>
              {shown.map(s => (
                <tr key={s.id}>
                  <td>{s.code}</td>
                  <td>{s.name}</td>
                  <td>{s.isDangerous ? 'Có' : 'Không'}</td>
                  <td>
                    <Chip tone={s.isActive ? 'green' : 'grey'}>{s.isActive ? 'Đang dùng' : 'Ngừng dùng'}</Chip>
                  </td>
                  <td><button type="button" className="st-link" onClick={() => startEdit(s)}>Sửa</button></td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr><td colSpan={5} className="st-empty">Không tìm thấy triệu chứng.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <form className="st-card st-panel" onSubmit={submit}>
          <h3>{editing ? `Sửa triệu chứng ${editing.code}` : 'Thêm triệu chứng'}</h3>
          <div className="st-field">
            <label htmlFor="sym-name">Tên triệu chứng</label>
            <input id="sym-name" ref={nameRef} className="st-input" value={name}
              onChange={e => setName(e.target.value)} placeholder="Ví dụ: Chóng mặt" maxLength={100} />
          </div>
          <label className="st-check">
            <input type="checkbox" checked={instant} onChange={e => setInstant(e.target.checked)} />
            Gửi cảnh báo ngay cho bác sĩ
          </label>
          {editing && (
            <div className="st-field">
              <label htmlFor="sym-active">Trạng thái</label>
              <select id="sym-active" className="st-input" value={active ? '1' : '0'}
                onChange={e => setActive(e.target.value === '1')}>
                <option value="1">Đang dùng</option>
                <option value="0">Ngừng dùng</option>
              </select>
            </div>
          )}
          {msg && <div className={`st-msg ${msg.ok ? 'st-msg--ok' : 'st-msg--err'}`}>{msg.text}</div>}
          <button type="submit" className="st-btn st-btn--block" disabled={saving}>
            <IconCheck size={18} /> {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
          {editing && (
            <button type="button" className="st-btn st-btn--ghost st-btn--block" onClick={startAdd}>
              Hủy sửa
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
