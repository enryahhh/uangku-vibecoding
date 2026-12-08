import { describe, expect, it } from 'vitest'
import {
  buildTopExpenseSlices,
  calculateTodaySpendingStatus,
} from '@/modules/dashboard/domain/dashboardAggregator'
import {
  DASHBOARD_CHART_COLORS,
  OTHER_CATEGORY_SLICE_COLOR,
  OTHER_CATEGORY_SLICE_ID,
  OTHER_CATEGORY_SLICE_NAME,
  type DashboardCategoryMeta,
} from '@/modules/dashboard/domain/dashboard.types'

const SAMPLE_CATEGORIES: DashboardCategoryMeta[] = [
  { id: 'cat_makan', name: 'Makan & Minum', color: '#157A54' },
  { id: 'cat_transport', name: 'Transportasi', color: '#2D5B75' },
  { id: 'cat_belanja', name: 'Belanja', color: '#C68B2C' },
  { id: 'cat_tagihan', name: 'Tagihan', color: '#C2594B' },
  { id: 'cat_hiburan', name: 'Hiburan', color: '#526058' },
  { id: 'cat_kesehatan', name: 'Kesehatan', color: '#115E42' },
  { id: 'cat_edukasi', name: 'Edukasi', color: '#B4690E' },
  { id: 'cat_keluarga', name: 'Keluarga', color: '#C23B3B' },
]

describe('dashboardAggregator — buildTopExpenseSlices', () => {
  it('returns empty array when there are 0 categories or all expenses are 0 (Edge Case E2)', () => {
    expect(buildTopExpenseSlices({}, SAMPLE_CATEGORIES)).toEqual([])
    expect(
      buildTopExpenseSlices(
        { cat_makan: 0, cat_transport: -10_000, cat_belanja: Number.NaN },
        SAMPLE_CATEGORIES,
      ),
    ).toEqual([])
  })

  it('returns sorted slices without grouping when count <= maxSlices (3 categories)', () => {
    const slices = buildTopExpenseSlices(
      {
        cat_transport: 200_000,
        cat_makan: 500_000,
        cat_belanja: 300_000,
      },
      SAMPLE_CATEGORIES,
    )

    expect(slices).toHaveLength(3)
    expect(slices[0]).toEqual({
      categoryId: 'cat_makan',
      name: 'Makan & Minum',
      color: DASHBOARD_CHART_COLORS[0],
      amount: 500_000,
      percent: 50,
    })
    expect(slices[1]).toEqual({
      categoryId: 'cat_belanja',
      name: 'Belanja',
      color: DASHBOARD_CHART_COLORS[1],
      amount: 300_000,
      percent: 30,
    })
    expect(slices[2]).toEqual({
      categoryId: 'cat_transport',
      name: 'Transportasi',
      color: DASHBOARD_CHART_COLORS[2],
      amount: 200_000,
      percent: 20,
    })
  })

  it('does not create "Lainnya" slice when count equals maxSlices (5 categories)', () => {
    const slices = buildTopExpenseSlices(
      {
        cat_makan: 500_000,
        cat_transport: 200_000,
        cat_belanja: 150_000,
        cat_tagihan: 100_000,
        cat_hiburan: 50_000,
      },
      SAMPLE_CATEGORIES,
    )

    expect(slices).toHaveLength(5)
    expect(slices.map((s) => s.categoryId)).toEqual([
      'cat_makan',
      'cat_transport',
      'cat_belanja',
      'cat_tagihan',
      'cat_hiburan',
    ])
    expect(slices.some((s) => s.categoryId === OTHER_CATEGORY_SLICE_ID)).toBe(false)
  })

  it('groups rank 5+ categories into a single "Lainnya" slice when > 5 categories (Edge Case E3)', () => {
    const slices = buildTopExpenseSlices(
      {
        cat_makan: 400_000,
        cat_transport: 200_000,
        cat_belanja: 150_000,
        cat_tagihan: 100_000,
        cat_hiburan: 60_000,
        cat_kesehatan: 40_000,
        cat_edukasi: 30_000,
        cat_keluarga: 20_000,
      },
      SAMPLE_CATEGORIES,
    )

    // Total = 1,000,000 -> Top 4 = 850,000, Lainnya = 150,000 (15%)
    expect(slices).toHaveLength(5)
    expect(slices.slice(0, 4).map((s) => s.categoryId)).toEqual([
      'cat_makan',
      'cat_transport',
      'cat_belanja',
      'cat_tagihan',
    ])
    expect(slices[4]).toEqual({
      categoryId: OTHER_CATEGORY_SLICE_ID,
      name: OTHER_CATEGORY_SLICE_NAME,
      color: OTHER_CATEGORY_SLICE_COLOR,
      amount: 150_000,
      percent: 15,
    })

    const totalPercent = slices.reduce((sum, s) => sum + s.percent, 0)
    expect(totalPercent).toBeCloseTo(100, 1)
  })

  it('uses fallback label for unknown category IDs and breaks amount ties alphabetically', () => {
    const slices = buildTopExpenseSlices(
      {
        cat_transport: 100_000,
        cat_belanja: 100_000,
        unknown_cat: 50_000,
      },
      SAMPLE_CATEGORIES,
    )

    expect(slices[0]?.categoryId).toBe('cat_belanja')
    expect(slices[1]?.categoryId).toBe('cat_transport')
    expect(slices[2]?.name).toBe('Kategori Lainnya')
  })
})

describe('dashboardAggregator — calculateTodaySpendingStatus', () => {
  it('handles unspent day (spentToday = 0)', () => {
    const status = calculateTodaySpendingStatus(0, 100_000)

    expect(status).toEqual({
      dailyExpenseCap: 100_000,
      spentToday: 0,
      remainingToday: 100_000,
      isExceeded: false,
      usagePercent: 0,
    })
  })

  it('handles partially spent day (AC-3: Rp40.000 / Rp100.000)', () => {
    const status = calculateTodaySpendingStatus(40_000, 100_000)

    expect(status).toEqual({
      dailyExpenseCap: 100_000,
      spentToday: 40_000,
      remainingToday: 60_000,
      isExceeded: false,
      usagePercent: 40,
    })
  })

  it('handles exact daily cap without marking as exceeded', () => {
    const status = calculateTodaySpendingStatus(100_000, 100_000)

    expect(status).toEqual({
      dailyExpenseCap: 100_000,
      spentToday: 100_000,
      remainingToday: 0,
      isExceeded: false,
      usagePercent: 100,
    })
  })

  it('handles exceeded daily cap with negative remainingToday and capped usagePercent = 100', () => {
    const status = calculateTodaySpendingStatus(135_000, 100_000)

    expect(status).toEqual({
      dailyExpenseCap: 100_000,
      spentToday: 135_000,
      remainingToday: -35_000,
      isExceeded: true,
      usagePercent: 100,
    })
  })

  it('handles zero dailyExpenseCap safely without NaN', () => {
    const status = calculateTodaySpendingStatus(25_000, 0)

    expect(status).toEqual({
      dailyExpenseCap: 0,
      spentToday: 25_000,
      remainingToday: -25_000,
      isExceeded: true,
      usagePercent: 100,
    })
  })
})
