import type { DefaultCategorySeed } from './auth.types'

/**
 * Deterministic default categories seeded idempotently for every new UangKu user.
 * 4 Income categories + 9 Expense categories = 13 total categories (SPEC-001 AC-1).
 */
export const DEFAULT_CATEGORIES: readonly DefaultCategorySeed[] = Object.freeze([
  // Pemasukan (4)
  {
    id: 'cat_inc_gaji',
    name: 'Gaji',
    type: 'income',
    icon: 'Wallet',
    color: '#157A54',
    isDefault: true,
  },
  {
    id: 'cat_inc_freelance',
    name: 'Freelance',
    type: 'income',
    icon: 'Laptop',
    color: '#2D5B75',
    isDefault: true,
  },
  {
    id: 'cat_inc_bonus',
    name: 'Bonus',
    type: 'income',
    icon: 'Gift',
    color: '#C68B2C',
    isDefault: true,
  },
  {
    id: 'cat_inc_lainnya',
    name: 'Lainnya',
    type: 'income',
    icon: 'CirclePlus',
    color: '#86948C',
    isDefault: true,
  },

  // Pengeluaran (9)
  {
    id: 'cat_exp_keluarga',
    name: 'Keluarga',
    type: 'expense',
    icon: 'Users',
    color: '#157A54',
    isDefault: true,
  },
  {
    id: 'cat_exp_makan_minum',
    name: 'Makan & Minum',
    type: 'expense',
    icon: 'Utensils',
    color: '#C68B2C',
    isDefault: true,
  },
  {
    id: 'cat_exp_transportasi',
    name: 'Transportasi',
    type: 'expense',
    icon: 'Car',
    color: '#2D5B75',
    isDefault: true,
  },
  {
    id: 'cat_exp_tagihan',
    name: 'Tagihan',
    type: 'expense',
    icon: 'Receipt',
    color: '#C2594B',
    isDefault: true,
  },
  {
    id: 'cat_exp_belanja',
    name: 'Belanja',
    type: 'expense',
    icon: 'ShoppingBag',
    color: '#B4690E',
    isDefault: true,
  },
  {
    id: 'cat_exp_hiburan',
    name: 'Hiburan',
    type: 'expense',
    icon: 'Film',
    color: '#526058',
    isDefault: true,
  },
  {
    id: 'cat_exp_tabungan',
    name: 'Tabungan',
    type: 'expense',
    icon: 'PiggyBank',
    color: '#115E42',
    isDefault: true,
  },
  {
    id: 'cat_exp_biaya_admin',
    name: 'Biaya Admin',
    type: 'expense',
    icon: 'Landmark',
    color: '#C23B3B',
    isDefault: true,
  },
  {
    id: 'cat_exp_lainnya',
    name: 'Lainnya',
    type: 'expense',
    icon: 'Tag',
    color: '#86948C',
    isDefault: true,
  },
])
