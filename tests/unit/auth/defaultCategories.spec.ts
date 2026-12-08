import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '@/modules/auth/domain/defaultCategories'

describe('DEFAULT_CATEGORIES (deterministic seed data)', () => {
  it('contains exactly 13 default categories per SPEC-001 AC-1', () => {
    expect(DEFAULT_CATEGORIES).toHaveLength(13)
  })

  it('has strictly unique deterministic IDs for idempotent seeding', () => {
    const ids = DEFAULT_CATEGORIES.map((c) => c.id)
    expect(new Set(ids).size).toBe(DEFAULT_CATEGORIES.length)
    for (const id of ids) {
      expect(id).toMatch(/^cat_(inc|exp)_[a-z0-9_]+$/)
    }
  })

  it('includes both income (4) and expense (9) categories', () => {
    const income = DEFAULT_CATEGORIES.filter((c) => c.type === 'income')
    const expense = DEFAULT_CATEGORIES.filter((c) => c.type === 'expense')

    expect(income).toHaveLength(4)
    expect(expense).toHaveLength(9)

    expect(income.map((c) => c.name)).toEqual(['Gaji', 'Freelance', 'Bonus', 'Lainnya'])
    expect(expense.map((c) => c.name)).toEqual([
      'Keluarga',
      'Makan & Minum',
      'Transportasi',
      'Tagihan',
      'Belanja',
      'Hiburan',
      'Tabungan',
      'Biaya Admin',
      'Lainnya',
    ])
  })

  it('marks every seed category with isDefault: true, non-empty icon, and valid hex color', () => {
    for (const category of DEFAULT_CATEGORIES) {
      expect(category.isDefault).toBe(true)
      expect(category.icon.trim().length).toBeGreaterThan(0)
      expect(category.color).toMatch(/^#[0-9A-Fa-f]{6}$/)
    }
  })
})
