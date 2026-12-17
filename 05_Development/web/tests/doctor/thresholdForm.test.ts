import { describe, expect, it } from 'vitest'
import { thresholdErrors } from '../../src/doctor/thresholdForm'

const form = (heartRateLow: string, heartRateHigh: string, spo2Low: string) => ({ heartRateLow, heartRateHigh, spo2Low })

describe('thresholdErrors', () => {
  it('accepts the defaults and a raised high heart rate', () => {
    expect(thresholdErrors(form('60', '100', '90'))).toEqual({})
    expect(thresholdErrors(form('60', '120', '90'))).toEqual({})
  })

  it('needs whole numbers inside the allowed range', () => {
    const errors = thresholdErrors(form('', '120.5', '50'))
    expect(errors.heartRateLow).toContain('cần nhập một số')
    expect(errors.heartRateHigh).toContain('số nguyên')
    expect(errors.spo2Low).toContain('từ 70 đến 99 %')
  })

  it('needs the low heart rate below the high one', () => {
    expect(thresholdErrors(form('90', '90', '90')).heartRateHigh).toBe(
      'Ngưỡng nhịp tim cao phải lớn hơn ngưỡng nhịp tim thấp.',
    )
  })
})
