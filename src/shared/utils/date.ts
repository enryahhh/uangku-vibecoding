/**
 * Pure date utilities.
 * Per ARCHITECTURE.md Rule #4, all date functions accept explicit Date inputs
 * and never read implicit system clock (`new Date()`) internally.
 */

const MS_PER_DAY = 86_400_000

/**
 * Returns local month key in "YYYY-MM" format.
 */
export function toMonthKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

/**
 * Returns the total number of calendar days in the given date's month
 * (accurately handles leap years: 28/29 Feb, 30, 31).
 */
export function getDaysInMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
}

/**
 * Returns remaining calendar days in the month inclusive of `today`.
 * Always returns at least 1 (including on the final day of the month).
 */
export function getRemainingDaysInMonth(today: Date): number {
  const totalDays = getDaysInMonth(today)
  const currentDay = today.getDate()
  return Math.max(1, totalDays - currentDay + 1)
}

/**
 * Returns the signed calendar day difference (`toDate - fromDate`),
 * ignoring time-of-day (hours/minutes/seconds) and immune to DST shifts.
 */
export function diffCalendarDays(fromDate: Date, toDate: Date): number {
  const fromUtc = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate())
  const toUtc = Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate())
  return Math.round((toUtc - fromUtc) / MS_PER_DAY)
}

/**
 * Returns a new local Date at midnight shifted by `days` calendar days from `baseDate`.
 * Immune to mutating the input Date and handles month/year/leap-year rollovers cleanly.
 */
export function addDays(baseDate: Date, days: number): Date {
  const normalizedDays = Number.isFinite(days) ? Math.round(days) : 0
  return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + normalizedDays)
}
