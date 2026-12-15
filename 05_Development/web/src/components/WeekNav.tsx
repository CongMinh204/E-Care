import { addDays } from './week'

interface WeekNavProps {
  monday: Date
  onChange: (monday: Date) => void
  disabled?: boolean
}

/** "Tuần trước" / "Tuần sau" buttons. */
export function WeekNav({ monday, onChange, disabled }: WeekNavProps) {
  return (
    <div className="schedule-nav">
      <button type="button" className="btn-outline" disabled={disabled} onClick={() => onChange(addDays(monday, -7))}>
        ‹ Tuần trước
      </button>
      <button type="button" className="btn-outline" disabled={disabled} onClick={() => onChange(addDays(monday, 7))}>
        Tuần sau ›
      </button>
    </div>
  )
}
