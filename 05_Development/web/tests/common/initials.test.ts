import { describe, expect, it } from 'vitest'
import { initials } from '../../src/common/initials'

describe('initials', () => {
  it('takes the first letters of the last two words', () => {
    expect(initials('Trần Minh Quân')).toBe('MQ')
  })

  it('works with one word and extra spaces', () => {
    expect(initials('  An ')).toBe('A')
    expect(initials('')).toBe('')
  })
})
