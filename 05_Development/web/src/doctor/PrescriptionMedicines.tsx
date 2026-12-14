import type { PrescriptionItem } from '../types/clinical'

interface Props {
  items: PrescriptionItem[]
}

/** Retired versions omit dates because the original start date is not in their DTO. */
export function PrescriptionMedicines({ items }: Props) {
  return <div className="dr-table-wrap">
    <table className="dr-table dr-rx-medicines">
      <thead><tr><th>Thuốc &amp; cách dùng</th><th>Liều mỗi lần</th><th>Giờ uống</th>
        <th>Số ngày dùng</th></tr></thead>
      <tbody>{items.map(item => {
        return <tr key={item.itemId}>
          <td><strong>{item.medicineName}</strong>
            {item.instructions && <small>{item.instructions}</small>}</td>
          <td>{item.dosage} {item.unit}</td>
          <td>{item.scheduleTimes.split(',').map(time =>
            <span key={time} className="dr-rx-time">{time.trim()}</span>)}</td>
          <td>{item.durationDays} ngày
          </td>
        </tr>
      })}</tbody>
    </table>
  </div>
}
