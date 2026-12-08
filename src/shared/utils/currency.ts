/**
 * Pure IDR currency formatting & parsing utilities.
 * All monetary amounts in UangKu are integer Rupiah (no floating-point decimals).
 */

function formatThousands(absInteger: number): string {
  return String(absInteger).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/**
 * Formats an integer Rupiah amount into compact Indonesian format without decimals:
 * - 0         -> "Rp0"
 * - 1500000   -> "Rp1.500.000"
 * - -500000   -> "-Rp500.000"
 */
export function formatIDR(amount: number): string {
  if (!Number.isFinite(amount)) {
    return 'Rp0'
  }
  const rounded = Math.round(amount)
  if (rounded === 0) {
    return 'Rp0'
  }
  const prefix = rounded < 0 ? '-Rp' : 'Rp'
  return `${prefix}${formatThousands(Math.abs(rounded))}`
}

/**
 * Parses a raw user input string (e.g. "Rp 2.500.000", "2500000")
 * by stripping all non-digit characters and returning a non-negative integer.
 */
export function parseIDRInput(raw: string): number {
  const digitsOnly = raw.replace(/\D/g, '')
  if (!digitsOnly) {
    return 0
  }
  const parsed = Number.parseInt(digitsOnly, 10)
  return Number.isSafeInteger(parsed) ? parsed : Number.MAX_SAFE_INTEGER
}

/**
 * Formats a non-negative integer for numeric input display with thousand separators ("1.500.000").
 * Returns empty string for 0 to keep placeholders visible when empty.
 */
export function formatIDRDigits(amount: number): string {
  if (!Number.isFinite(amount)) {
    return ''
  }
  const rounded = Math.max(0, Math.round(amount))
  if (rounded === 0) {
    return ''
  }
  return formatThousands(rounded)
}
