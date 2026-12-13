import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import { SHIFT_TYPES, type ShiftType } from '../types/workSchedule'
import { cellKey, toIsoDate, weekDays } from './week'
import '../css/WeekScheduleGrid.css'

/** Hours of each shift, the same as ShiftType in the back end. */
const SHIFT_HOURS: Record<ShiftType, string> = {
  Morning: '07:00 - 11:30',
  Afternoon: '13:00 - 17:00',
}

const DAY_KEYS: MessageKey[] = [
  'schedule.day.mon',
  'schedule.day.tue',
  'schedule.day.wed',
  'schedule.day.thu',
  'schedule.day.fri',
  'schedule.day.sat',
  'schedule.day.sun',
]

const SHIFT_KEYS: Record<ShiftType, MessageKey> = {
  Morning: 'schedule.shift.Morning',
  Afternoon: 'schedule.shift.Afternoon',
}

interface WeekScheduleGridProps {
  monday: Date
  /** Cells the doctor works (see cellKey). */
  working: ReadonlySet<string>
  /** Number of appointments per cell (see cellKey); cells with appointments are locked. */
  appointments?: ReadonlyMap<string, number>
  /** Given: cells are buttons that switch between working and day off. */
  onToggle?: (key: string) => void
  disabled?: boolean
  /** yyyy-MM-dd; days before it are history and cannot be changed (shown as past). */
  today?: string
}

/** "15/12" of a date. */
function dayMonth(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** Grid of one week: rows Morning / Afternoon, columns Monday ... Sunday. */
export function WeekScheduleGrid({ monday, working, appointments, onToggle, disabled, today }: WeekScheduleGridProps) {
  const { t } = useI18n()
  const days = weekDays(monday)

  return (
    <div className="week-grid" role="table">
      <div className="week-grid-row" role="row">
        <div className="week-grid-corner" role="columnheader" />
        {DAY_KEYS.map((key, i) => (
          <div key={key} className="week-grid-day" role="columnheader">
            {t(key)}
            <span className="week-grid-date">{dayMonth(days[i])}</span>
          </div>
        ))}
      </div>
      {SHIFT_TYPES.map((shift) => (
        <div key={shift} className="week-grid-row" role="row">
          <div className="week-grid-shift" role="rowheader">
            {t(SHIFT_KEYS[shift])}
          </div>
          {days.map((day) => {
            const key = cellKey(toIsoDate(day), shift)
            const isWorking = working.has(key)
            const booked = appointments?.get(key) ?? 0
            const past = today !== undefined && toIsoDate(day) < today
            const locked = isWorking && booked > 0
            const className =
              `week-grid-cell${isWorking ? ' working' : ''}${onToggle && !past ? ' editable' : ''}` +
              `${locked ? ' locked' : ''}${past ? ' past' : ''}`
            const content = (
              <>
                <span>{isWorking ? SHIFT_HOURS[shift] : t('schedule.dayOff')}</span>
                {locked && (
                  <span className="week-grid-booked">
                    {booked} {t('schedule.appointments')}
                  </span>
                )}
              </>
            )
            return (
              <div key={key} role="cell">
                {onToggle ? (
                  <button
                    type="button"
                    className={className}
                    aria-pressed={isWorking}
                    disabled={disabled || locked || past}
                    title={
                      past ? t('schedule.staff.pastHint') : locked ? t('schedule.staff.lockedHint') : undefined
                    }
                    onClick={() => onToggle(key)}
                  >
                    {content}
                  </button>
                ) : (
                  <div className={className}>{content}</div>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
