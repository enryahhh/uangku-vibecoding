export type CategoryType = 'income' | 'expense'

export interface Category {
  id: string
  name: string
  type: CategoryType
  icon: string
  color: string
  isDefault: boolean
  createdAt?: Date
}

export interface CreateCategoryInput {
  name: string
  type: CategoryType
  icon: string
  color: string
}

export const CATEGORY_COLOR_PALETTE: ReadonlyArray<{ value: string; label: string }> = [
  { value: '#157A54', label: 'Hijau Botanical' },
  { value: '#2D5B75', label: 'Biru Slate' },
  { value: '#C68B2C', label: 'Ochre Hangat' },
  { value: '#C2594B', label: 'Terakota' },
  { value: '#B4690E', label: 'Amber' },
  { value: '#526058', label: 'Abu Sage' },
  { value: '#115E42', label: 'Hijau Tua' },
  { value: '#C23B3B', label: 'Merah Bata' },
]

export const CATEGORY_ICON_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Utensils', label: 'Makan' },
  { value: 'Car', label: 'Transport' },
  { value: 'ShoppingBag', label: 'Belanja' },
  { value: 'Receipt', label: 'Tagihan' },
  { value: 'Home', label: 'Rumah' },
  { value: 'HeartPulse', label: 'Kesehatan' },
  { value: 'GraduationCap', label: 'Edukasi' },
  { value: 'Film', label: 'Hiburan' },
  { value: 'Users', label: 'Keluarga' },
  { value: 'PiggyBank', label: 'Tabungan' },
  { value: 'Wallet', label: 'Gaji / Dompet' },
  { value: 'Laptop', label: 'Freelance' },
  { value: 'Gift', label: 'Bonus / Hadiah' },
  { value: 'Tag', label: 'Umum' },
]
