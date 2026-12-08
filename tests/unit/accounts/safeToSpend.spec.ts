import { describe, expect, it } from 'vitest'
import {
  calculateAccountDeficit,
  calculateSafeToSpend,
  calculateTotalPortfolioSummary,
  canArchiveAccount,
  evaluateSpendGuardrail,
  validateAdjustedEarmarkAmount,
  validateNewEarmarkAmount,
} from '@/modules/accounts/domain/safeToSpend'
import type { Account } from '@/modules/accounts/domain/account.types'
import type { Earmark } from '@/modules/accounts/domain/earmark.types'

function makeAccount(overrides: Partial<Account> = {}): Account {
  const now = new Date('2026-12-08T00:00:00Z')
  return {
    id: 'acc-1',
    name: 'Tabungan BCA',
    type: 'bank',
    balance: 5_000_000,
    earmarkedTotal: 2_000_000,
    color: '#157A54',
    icon: 'Landmark',
    isArchived: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

function makeEarmark(overrides: Partial<Earmark> = {}): Earmark {
  const now = new Date('2026-12-08T00:00:00Z')
  return {
    id: 'em-1',
    accountId: 'acc-1',
    name: 'Mahar',
    amount: 2_000_000,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('safeToSpend domain rules', () => {
  describe('calculateSafeToSpend', () => {
    it('calculates normal safe-to-spend with active earmarks', () => {
      expect(calculateSafeToSpend(5_000_000, 2_000_000)).toBe(3_000_000)
    })

    it('returns full balance when earmarkedTotal is 0', () => {
      expect(calculateSafeToSpend(5_000_000, 0)).toBe(5_000_000)
    })

    it('returns 0 when earmarkedTotal equals balance', () => {
      expect(calculateSafeToSpend(2_000_000, 2_000_000)).toBe(0)
    })

    it('returns negative safe-to-spend in deficit state (Edge Case E2)', () => {
      expect(calculateSafeToSpend(1_500_000, 2_000_000)).toBe(-500_000)
    })

    it('normalizes non-finite inputs safely to 0 and clamps negative earmarkedTotal to 0', () => {
      expect(calculateSafeToSpend(Number.NaN, 100_000)).toBe(-100_000)
      expect(calculateSafeToSpend(500_000, Number.POSITIVE_INFINITY)).toBe(500_000)
      expect(calculateSafeToSpend(500_000, -100_000)).toBe(500_000)
    })
  })

  describe('calculateAccountDeficit', () => {
    it('returns 0 when safe-to-spend is positive or zero', () => {
      expect(calculateAccountDeficit(5_000_000, 2_000_000)).toBe(0)
      expect(calculateAccountDeficit(2_000_000, 2_000_000)).toBe(0)
    })

    it('returns 0 when account has no earmarks even if balance is 0 or negative', () => {
      expect(calculateAccountDeficit(0, 0)).toBe(0)
      expect(calculateAccountDeficit(-200_000, 0)).toBe(0)
      expect(calculateAccountDeficit(100_000, Number.NaN)).toBe(0)
    })

    it('returns positive deficit amount when balance falls below earmarkedTotal (Edge Case E2)', () => {
      expect(calculateAccountDeficit(1_500_000, 2_000_000)).toBe(500_000)
    })
  })

  describe('evaluateSpendGuardrail', () => {
    it('marks expense strictly below safe-to-spend as safe', () => {
      const account = makeAccount({ balance: 5_000_000, earmarkedTotal: 2_000_000 })
      const earmarks = [makeEarmark({ name: 'Mahar', amount: 2_000_000 })]

      const result = evaluateSpendGuardrail(account, earmarks, 1_000_000)

      expect(result).toEqual({
        safeToSpendBefore: 3_000_000,
        safeToSpendAfter: 2_000_000,
        isBreachingEarmark: false,
        breachAmount: 0,
        isInsufficientBalance: false,
        affectedEarmarks: [],
      })
    })

    it('marks expense exactly equal to safe-to-spend as safe', () => {
      const account = makeAccount({ balance: 5_000_000, earmarkedTotal: 2_000_000 })
      const earmarks = [makeEarmark({ name: 'Mahar', amount: 2_000_000 })]

      const result = evaluateSpendGuardrail(account, earmarks, 3_000_000)

      expect(result).toEqual({
        safeToSpendBefore: 3_000_000,
        safeToSpendAfter: 0,
        isBreachingEarmark: false,
        breachAmount: 0,
        isInsufficientBalance: false,
        affectedEarmarks: [],
      })
    })

    it('detects earmark breach accurately with affected earmarks (AC-4)', () => {
      const account = makeAccount({ balance: 5_000_000, earmarkedTotal: 2_000_000 })
      const earmarks = [
        makeEarmark({ id: 'em-1', accountId: 'acc-1', name: 'Mahar', amount: 2_000_000 }),
        makeEarmark({ id: 'em-2', accountId: 'acc-2', name: 'Lainnya', amount: 500_000 }),
        makeEarmark({ id: 'em-3', accountId: 'acc-1', name: 'Kosong', amount: 0 }),
      ]

      const result = evaluateSpendGuardrail(account, earmarks, 3_500_000)

      expect(result).toEqual({
        safeToSpendBefore: 3_000_000,
        safeToSpendAfter: -500_000,
        isBreachingEarmark: true,
        breachAmount: 500_000,
        isInsufficientBalance: false,
        affectedEarmarks: [{ id: 'em-1', name: 'Mahar', amount: 2_000_000 }],
      })
    })

    it('flags insufficient balance when expense exceeds total balance (with and without earmarks)', () => {
      const withEarmark = makeAccount({ balance: 5_000_000, earmarkedTotal: 2_000_000 })
      const earmarks = [makeEarmark({ name: 'Mahar', amount: 2_000_000 })]

      const resWithEarmark = evaluateSpendGuardrail(withEarmark, earmarks, 5_500_000)
      expect(resWithEarmark.isInsufficientBalance).toBe(true)
      expect(resWithEarmark.isBreachingEarmark).toBe(true)
      expect(resWithEarmark.breachAmount).toBe(2_500_000)
      expect(resWithEarmark.affectedEarmarks).toHaveLength(1)

      const noEarmark = makeAccount({ balance: 1_000_000, earmarkedTotal: 0 })
      const resNoEarmark = evaluateSpendGuardrail(noEarmark, [], 1_500_000)
      expect(resNoEarmark.isInsufficientBalance).toBe(true)
      expect(resNoEarmark.isBreachingEarmark).toBe(false)
      expect(resNoEarmark.breachAmount).toBe(0)
      expect(resNoEarmark.affectedEarmarks).toEqual([])
    })

    it('calculates additional breachAmount honestly when account is already in deficit', () => {
      const deficitAccount = makeAccount({ balance: 1_500_000, earmarkedTotal: 2_000_000 })
      const earmarks = [makeEarmark({ name: 'Mahar', amount: 2_000_000 })]

      const result = evaluateSpendGuardrail(deficitAccount, earmarks, 300_000)

      expect(result).toEqual({
        safeToSpendBefore: -500_000,
        safeToSpendAfter: -800_000,
        isBreachingEarmark: true,
        breachAmount: 300_000,
        isInsufficientBalance: false,
        affectedEarmarks: [{ id: 'em-1', name: 'Mahar', amount: 2_000_000 }],
      })
    })

    it('handles zero or non-finite inputs without false breaches', () => {
      const deficitAccount = makeAccount({ balance: 1_500_000, earmarkedTotal: 2_000_000 })
      const earmarks = [makeEarmark()]

      const zeroResult = evaluateSpendGuardrail(deficitAccount, earmarks, 0)
      expect(zeroResult.isBreachingEarmark).toBe(false)
      expect(zeroResult.breachAmount).toBe(0)

      const nanAccount = makeAccount({
        balance: Number.NaN,
        earmarkedTotal: Number.NaN,
      })
      const nanResult = evaluateSpendGuardrail(nanAccount, [], Number.NaN)
      expect(nanResult.safeToSpendBefore).toBe(0)
      expect(nanResult.safeToSpendAfter).toBe(0)
      expect(nanResult.isInsufficientBalance).toBe(false)
    })
  })

  describe('calculateTotalPortfolioSummary', () => {
    it('aggregates active accounts and excludes archived accounts (Edge Case E4)', () => {
      const accounts = [
        makeAccount({ id: 'a1', balance: 5_000_000, earmarkedTotal: 2_000_000, isArchived: false }),
        makeAccount({ id: 'a2', balance: 1_500_000, earmarkedTotal: 500_000, isArchived: false }),
        makeAccount({ id: 'a3', balance: 9_000_000, earmarkedTotal: 0, isArchived: true }),
      ]

      expect(calculateTotalPortfolioSummary(accounts)).toEqual({
        totalBalance: 6_500_000,
        totalEarmarked: 2_500_000,
        totalSafeToSpend: 4_000_000,
        hasDeficitAccount: false,
      })
    })

    it('flags hasDeficitAccount when at least one active account is in deficit', () => {
      const accounts = [
        makeAccount({ id: 'a1', balance: 1_500_000, earmarkedTotal: 2_000_000, isArchived: false }),
        makeAccount({ id: 'a2', balance: 300_000, earmarkedTotal: 0, isArchived: false }),
      ]

      expect(calculateTotalPortfolioSummary(accounts)).toEqual({
        totalBalance: 1_800_000,
        totalEarmarked: 2_000_000,
        totalSafeToSpend: -200_000,
        hasDeficitAccount: true,
      })
    })

    it('handles empty list and non-finite numeric fields safely', () => {
      expect(calculateTotalPortfolioSummary([])).toEqual({
        totalBalance: 0,
        totalEarmarked: 0,
        totalSafeToSpend: 0,
        hasDeficitAccount: false,
      })

      expect(
        calculateTotalPortfolioSummary([
          makeAccount({ balance: Number.NaN, earmarkedTotal: Number.NaN }),
        ]),
      ).toEqual({
        totalBalance: 0,
        totalEarmarked: 0,
        totalSafeToSpend: 0,
        hasDeficitAccount: false,
      })
    })
  })

  describe('earmark and archive domain validators', () => {
    it('validates new earmark amount against non-positive and Safe-to-Spend cap (E1 & E5)', () => {
      const account = makeAccount({ balance: 5_000_000, earmarkedTotal: 2_000_000 })

      expect(validateNewEarmarkAmount(account, 0)).toEqual({
        valid: false,
        maxAllowed: 3_000_000,
        reason: 'non_positive',
      })
      expect(validateNewEarmarkAmount(account, -100_000)).toEqual({
        valid: false,
        maxAllowed: 3_000_000,
        reason: 'non_positive',
      })
      expect(validateNewEarmarkAmount(account, Number.NaN)).toEqual({
        valid: false,
        maxAllowed: 3_000_000,
        reason: 'non_positive',
      })
      expect(validateNewEarmarkAmount(account, 3_500_000)).toEqual({
        valid: false,
        maxAllowed: 3_000_000,
        reason: 'exceeds_safe_to_spend',
      })
      expect(validateNewEarmarkAmount(account, 3_000_000)).toEqual({
        valid: true,
        maxAllowed: 3_000_000,
      })
    })

    it('validates adjusted earmark amount for increase, decrease, and deficit state', () => {
      const account = makeAccount({ balance: 5_000_000, earmarkedTotal: 2_000_000 })

      // Increase within available safe-to-spend (2M + 3M = 5M max)
      expect(validateAdjustedEarmarkAmount(account, 2_000_000, 4_000_000)).toEqual({
        valid: true,
        delta: 2_000_000,
        maxAllowed: 5_000_000,
      })

      // Increase exceeding available safe-to-spend
      expect(validateAdjustedEarmarkAmount(account, 2_000_000, 5_500_000)).toEqual({
        valid: false,
        delta: 3_500_000,
        maxAllowed: 5_000_000,
        reason: 'exceeds_safe_to_spend',
      })

      // Reduce earmark when account is in deficit (should be allowed!)
      const deficitAccount = makeAccount({ balance: 1_500_000, earmarkedTotal: 2_000_000 })
      expect(validateAdjustedEarmarkAmount(deficitAccount, 2_000_000, 1_500_000)).toEqual({
        valid: true,
        delta: -500_000,
        maxAllowed: 2_000_000,
      })

      // Reject 0 or negative (use delete/cairkan penuh instead)
      expect(validateAdjustedEarmarkAmount(account, 2_000_000, 0)).toEqual({
        valid: false,
        delta: -2_000_000,
        maxAllowed: 5_000_000,
        reason: 'non_positive',
      })

      // Non-finite current amount normalized safely
      expect(validateAdjustedEarmarkAmount(account, Number.NaN, 500_000)).toEqual({
        valid: true,
        delta: 500_000,
        maxAllowed: 3_000_000,
      })
    })

    it('blocks archiving accounts with active earmarks (Edge Case E3)', () => {
      expect(canArchiveAccount({ earmarkedTotal: 0 })).toBe(true)
      expect(canArchiveAccount({ earmarkedTotal: 500_000 })).toBe(false)
      expect(canArchiveAccount({ earmarkedTotal: Number.NaN })).toBe(true)
    })
  })
})
