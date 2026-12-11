import { useI18n } from '../i18n/context'
import { addDays } from './week'

interface WeekNavProps {
  monday: Date
  onChange: (monday: Date) => void
  disabled?: boolean
}

/** "Tuần trước" / "Tuần sau" buttons. */
export function WeekNav({ monday, onChange, disabled }: WeekNavProps) {
  const { t } = useI18n()
  return (
    <div className="schedule-nav">
      <button type="button" className="btn-outline" disabled={disabled} onClick={() => onChange(addDays(monday, -7))}>
        ‹ {t('schedule.prevWeek')}
      </button>
      <button type="button" className="btn-outline" disabled={disabled} onClick={() => onChange(addDays(monday, 7))}>
        {t('schedule.nextWeek')} ›
      </button>
    </div>
  )
}
