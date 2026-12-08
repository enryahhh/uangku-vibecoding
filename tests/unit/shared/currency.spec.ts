import { describe, expect, it } from 'vitest'
import { formatIDR, formatIDRDigits, parseIDRInput } from '@/shared/utils/currency'

describe('currency utilities (IDR integer formatting & parsing)', () => {
  describe('formatIDR', () => {
    it('formats zero without decimals', () => {
      expect(formatIDR(0)).toBe('Rp0')
      expect(formatIDR(-0)).toBe('Rp0')
    })

    it('formats positive integers with dot thousand separators', () => {
      expect(formatIDR(500)).toBe('Rp500')
      expect(formatIDR(1500)).toBe('Rp1.500')
      expect(formatIDR(1500000)).toBe('Rp1.500.000')
      expect(formatIDR(5000000)).toBe('Rp5.000.000')
      expect(formatIDR(1250000000)).toBe('Rp1.250.000.000')
    })

    it('formats negative integers with leading minus before Rp', () => {
      expect(formatIDR(-500)).toBe('-Rp500')
      expect(formatIDR(-250000)).toBe('-Rp250.000')
      expect(formatIDR(-1500000)).toBe('-Rp1.500.000')
    })

    it('rounds fractional input to nearest integer to prevent floating-point drift', () => {
      expect(formatIDR(1000.4)).toBe('Rp1.000')
      expect(formatIDR(1000.6)).toBe('Rp1.001')
      expect(formatIDR(-1000.6)).toBe('-Rp1.001')
    })

    it('handles non-finite numbers safely as Rp0', () => {
      expect(formatIDR(Number.NaN)).toBe('Rp0')
      expect(formatIDR(Number.POSITIVE_INFINITY)).toBe('Rp0')
      expect(formatIDR(Number.NEGATIVE_INFINITY)).toBe('Rp0')
    })
  })

  describe('parseIDRInput', () => {
    it('parses formatted IDR string into integer', () => {
      expect(parseIDRInput('Rp 2.500.000')).toBe(2500000)
      expect(parseIDRInput('Rp1.500.000')).toBe(1500000)
      expect(parseIDRInput('50000')).toBe(50000)
    })

    it('strips letters, punctuation, and whitespace', () => {
      expect(parseIDRInput('abc 12.345,-')).toBe(12345)
      expect(parseIDRInput('   000500  ')).toBe(500)
    })

    it('returns 0 for empty or non-digit strings', () => {
      expect(parseIDRInput('')).toBe(0)
      expect(parseIDRInput('Rp ')).toBe(0)
      expect(parseIDRInput('---')).toBe(0)
    })

    it('clamps excessively large digit sequences to MAX_SAFE_INTEGER', () => {
      expect(parseIDRInput('99999999999999999999999')).toBe(Number.MAX_SAFE_INTEGER)
    })
  })

  describe('formatIDRDigits', () => {
    it('formats positive integers without Rp prefix', () => {
      expect(formatIDRDigits(1500000)).toBe('1.500.000')
    })

    it('returns empty string for zero, negative, or non-finite values', () => {
      expect(formatIDRDigits(0)).toBe('')
      expect(formatIDRDigits(-100)).toBe('')
      expect(formatIDRDigits(Number.NaN)).toBe('')
    })
  })
})
