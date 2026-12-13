import { expect, it } from 'vitest'
import { dialNumber } from '../../src/doctor/callPhone'

it('keeps local and international phone prefixes', () => {
  expect(dialNumber('090 000-0000')).toBe('0900000000')
  expect(dialNumber('+84 (90) 000 0000')).toBe('+84900000000')
})

it('rejects missing, malformed and non-voice destinations', () => {
  for (const input of [null, undefined, '', '12', '1234567890123456', 'tel:12345678', '09000000x2',
    '++84900000000', '09+0000000', '09000000\n', '*12345678#', '09000000;123']) {
    expect(dialNumber(input)).toBeNull()
  }
})
