import type { AlertStatus, Severity } from '../api/staff/staffApi';
import type { Tone } from './StaffUi';

/** Vietnamese labels and chip colours of the alert codes, shared by the staff alert screens. */
export const SEVERITY: Record<Severity, { tone: Tone; label: string }> = {
  CRITICAL: { tone: 'red', label: 'Nghiêm trọng' },
  WARNING: { tone: 'amber', label: 'Cảnh báo' },
};

export const STATUS: Record<AlertStatus, { tone: Tone; label: string }> = {
  OPEN: { tone: 'red', label: 'Đang mở' },
  ACKNOWLEDGED: { tone: 'blue', label: 'Đã xác nhận' },
  RESOLVED: { tone: 'green', label: 'Đã xử lý' },
};

export const ALERT_TYPE: Record<string, string> = {
  VITAL_SIGN: 'Chỉ số sinh tồn',
  FALL: 'Té ngã',
  SOS: 'SOS',
  SYMPTOM: 'Triệu chứng',
};
