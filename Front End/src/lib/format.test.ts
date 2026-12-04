import { describe, expect, it } from 'vitest'
import { centsToDecimal, formatMoney, toCents } from './format'

describe('money formatting', () => {
  it('formats decimal strings without floating point', () => {
    expect(formatMoney('1234567.5')).toBe('ETB 1,234,567.50')
    expect(formatMoney('0.1', 'USD')).toBe('USD 0.10')
    expect(formatMoney('-180.00')).toBe('−ETB 180.00')
    expect(formatMoney(null)).toBe('—')
  })

  it('does exact cent arithmetic for previews', () => {
    // 0.1 + 0.2 style rounding errors must not appear.
    const total = toCents('0.10') + toCents('0.20')
    expect(centsToDecimal(total)).toBe('0.30')
    expect(centsToDecimal(toCents('120.50') * 3)).toBe('361.50')
    expect(toCents('-5.5')).toBe(-550)
  })
})
