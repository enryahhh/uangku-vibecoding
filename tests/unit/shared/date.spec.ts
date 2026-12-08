import { describe, expect, it } from 'vitest'
import {
  addDays,
  diffCalendarDays,
  getDaysInMonth,
  getRemainingDaysInMonth,
  toMonthKey,
} from '@/shared/utils/date'

describe('date utilities (pure, deterministic)', () => {
  describe('toMonthKey', () => {
    it('formats single-digit and double-digit months as YYYY-MM in local timezone', () => {
      expect(toMonthKey(new Date(2026, 0, 1))).toBe('2026-01')
      expect(toMonthKey(new Date(2026, 8, 15))).toBe('2026-09')
      expect(toMonthKey(new Date(2026, 11, 31))).toBe('2026-12')
    })
  })

  describe('getDaysInMonth', () => {
    it('handles 31-day and 30-day months', () => {
      expect(getDaysInMonth(new Date(2026, 0, 10))).toBe(31) // Jan
      expect(getDaysInMonth(new Date(2026, 3, 10))).toBe(30) // Apr
      expect(getDaysInMonth(new Date(2026, 11, 1))).toBe(31) // Dec
    })

    it('handles February in leap and non-leap years', () => {
      expect(getDaysInMonth(new Date(2024, 1, 1))).toBe(29) // leap year
      expect(getDaysInMonth(new Date(2026, 1, 1))).toBe(28) // non-leap year
      expect(getDaysInMonth(new Date(2000, 1, 1))).toBe(29) // century leap year
      expect(getDaysInMonth(new Date(2100, 1, 1))).toBe(28) // century non-leap year
    })
  })

  describe('getRemainingDaysInMonth', () => {
    it('returns full month count on the 1st of the month', () => {
      expect(getRemainingDaysInMonth(new Date(2026, 0, 1))).toBe(31)
      expect(getRemainingDaysInMonth(new Date(2024, 1, 1))).toBe(29)
      expect(getRemainingDaysInMonth(new Date(2026, 1, 1))).toBe(28)
    })

    it('returns inclusive remaining days mid-month', () => {
      expect(getRemainingDaysInMonth(new Date(2026, 11, 8))).toBe(24) // Dec 8..31 = 24 days
      expect(getRemainingDaysInMonth(new Date(2026, 3, 15))).toBe(16) // Apr 15..30 = 16 days
    })

    it('returns 1 on the last day of any month including Feb 28/29 and Dec 31', () => {
      expect(getRemainingDaysInMonth(new Date(2026, 1, 28))).toBe(1)
      expect(getRemainingDaysInMonth(new Date(2024, 1, 29))).toBe(1)
      expect(getRemainingDaysInMonth(new Date(2026, 11, 31))).toBe(1)
    })
  })

  describe('diffCalendarDays', () => {
    it('computes positive, zero, and negative day differences ignoring time of day', () => {
      const morning = new Date(2026, 11, 8, 8, 0, 0)
      const lateSameDay = new Date(2026, 11, 8, 23, 59, 59)
      const nextDayEarly = new Date(2026, 11, 9, 0, 1, 0)

      expect(diffCalendarDays(morning, lateSameDay)).toBe(0)
      expect(diffCalendarDays(lateSameDay, nextDayEarly)).toBe(1)
      expect(diffCalendarDays(nextDayEarly, morning)).toBe(-1)
    })

    it('computes accurate differences across leap-year February and year boundaries', () => {
      expect(diffCalendarDays(new Date(2024, 1, 28), new Date(2024, 2, 1))).toBe(2)
      expect(diffCalendarDays(new Date(2026, 1, 28), new Date(2026, 2, 1))).toBe(1)
      expect(diffCalendarDays(new Date(2026, 11, 31), new Date(2027, 0, 1))).toBe(1)
    })
  })

  describe('addDays', () => {
    it('adds positive, zero, and negative days without mutating input Date', () => {
      const base = new Date(2026, 11, 8, 15, 30, 0)
      const plusTen = addDays(base, 10)
      const sameDay = addDays(base, 0)
      const minusThree = addDays(base, -3)

      expect(base.getDate()).toBe(8)
      expect(plusTen.getFullYear()).toBe(2026)
      expect(plusTen.getMonth()).toBe(11)
      expect(plusTen.getDate()).toBe(18)
      expect(sameDay.getDate()).toBe(8)
      expect(sameDay.getHours()).toBe(0)
      expect(minusThree.getDate()).toBe(5)
    })

    it('handles month, year, leap-year rollovers and non-finite day counts safely', () => {
      const leapRoll = addDays(new Date(2024, 1, 28), 2)
      expect(leapRoll.getFullYear()).toBe(2024)
      expect(leapRoll.getMonth()).toBe(2)
      expect(leapRoll.getDate()).toBe(1)

      const yearRoll = addDays(new Date(2026, 11, 30), 5)
      expect(yearRoll.getFullYear()).toBe(2027)
      expect(yearRoll.getMonth()).toBe(0)
      expect(yearRoll.getDate()).toBe(4)

      const nanRoll = addDays(new Date(2026, 5, 15), Number.NaN)
      expect(nanRoll.getDate()).toBe(15)
    })
  })
})
