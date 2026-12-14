import type { PrescriptionItem } from '../types/clinical'
import { formatClinicDate } from './patientList'
import { getPrescriptionItemEndDate } from './prescriptionView'

interface Props {
  items: PrescriptionItem[]
  startDate?: string
  today?: string
}

/** Retired versions omit dates because the original start date is not in their DTO. */
export function PrescriptionMedicines({ items, startDate, today }: Props) {
  return <div className="dr-table-wrap">
    <table className="dr-table dr-rx-medicines">
      <thead><tr><th>Thuốc &amp; cách dùng</th><th>Liều mỗi lần</th><th>Giờ uống</th>
        <th>{startDate ? 'Thời gian dùng' : 'Số ngày dùng'}</th></tr></thead>
      <tbody>{items.map(item => {
        const finalDay = startDate ? getPrescriptionItemEndDate(startDate, item.durationDays) : null
        return <tr key={item.itemId}>
          <td><strong>{item.medicineName}</strong>
            {item.instructions && <small>{item.instructions}</small>}</td>
          <td>{item.dosage} {item.unit}</td>
          <td>{item.scheduleTimes.split(',').map(time =>
            <span key={time} className="dr-rx-time">{time.trim()}</span>)}</td>
          <td>{startDate && finalDay && <span>{formatClinicDate(startDate)} – {formatClinicDate(finalDay)}</span>}
            <small>{item.durationDays} ngày</small>
            {today && startDate && startDate > today && <small>Chưa đến ngày dùng</small>}
            {today && finalDay && finalDay < today && <small>Đã hết thời gian dùng</small>}
          </td>
        </tr>
      })}</tbody>
    </table>
  </div>
}
